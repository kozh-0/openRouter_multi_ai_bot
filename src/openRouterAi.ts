import axios, { type AxiosInstance } from "axios";
import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { setTimeout as delay } from "node:timers/promises";
import { InputFile, type Context } from "grammy";
import type {
  ImageGenerationResponse,
  ImageGenerationSettings,
  VideoGenerationOptions,
  VideoGenerationSettings,
  VideoJob,
} from "./interface.js";

class OpenRouterAI {
  private readonly client: AxiosInstance;
  private readonly klingOptions: VideoGenerationOptions = {
    model: "kwaivgi/kling-v3.0-std",
    // model: "kwaivgi/kling-v3.0-pro",
    // model: "kwaivgi/kling-video-o1",
    duration: 5,
    generateAudio: true,
    aspectRatio: "16:9",
    filePrefix: "kling",
    logPrefix: "Kling",
  };
  private readonly seedanceOptions: VideoGenerationOptions = {
    model: "bytedance/seedance-2.5-flash",
    duration: 4,
    aspectRatio: "16:9",
    generateAudio: true,
    filePrefix: "seedance",
    logPrefix: "Seedance",
  };
  private readonly veoOptions: VideoGenerationOptions = {
    model: "google/veo-3.1",
    duration: 4,
    generateAudio: true,
    aspectRatio: "16:9",
    resolution: "720p",
    filePrefix: "veo",
    logPrefix: "Veo",
  };
  private readonly wanOptions: VideoGenerationOptions = {
    model: "alibaba/wan-3.0",
    duration: 5,
    generateAudio: true,
    aspectRatio: "16:9",
    resolution: "720p",
    filePrefix: "wan",
    logPrefix: "Wan",
  };
  private readonly imageOptions: ImageGenerationSettings & {
    model: string;
    responseFormat: "url";
  } = {
    model: "bytedance-seed/seedream-5-5",
    responseFormat: "url",
    resolution: "2K",
    outputFormat: "jpeg",
  };
  private readonly mediaDirectory = path.resolve(process.cwd(), "media");

  constructor() {
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) throw new Error("OPENROUTER_API_KEY не найден");
    this.client = axios.create({
      baseURL: "https://openrouter.ai/api/v1",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      timeout: 60000,
    });
  }

  public async generateImage(
    ctx: Context,
    prompt: string,
    reference?: string,
    settings: ImageGenerationSettings = {},
  ): Promise<void> {
    const options = { ...this.imageOptions, ...settings };
    try {
      const { data } = await this.client.post<ImageGenerationResponse>("/images", {
        model: options.model,
        prompt,
        response_format: options.responseFormat,
        aspect_ratio: options.aspectRatio,
        resolution: options.resolution,
        output_format: options.outputFormat,
        input_references: reference
          ? [{ type: "image_url", image_url: { url: reference } }]
          : undefined,
      });
      const url = data.data?.[0]?.url;
      if (!url) throw new Error("OpenRouter не вернул ссылку на изображение");

      await ctx.replyWithPhoto(new InputFile(new URL(url), "image"), {
        caption: this.generationCaption("🖼", options.model, data.usage?.cost),
      });
    } catch (error) {
      console.error(
        "Ошибка генерации или отправки картинки",
        axios.isAxiosError(error) ? error.response?.status : undefined,
      );
      await ctx.reply(`❌ Ошибка генерации или отправки картинки:\n${this.getErrorMessage(error)}`);
    }
  }

  public async generateVideo(
    ctx: Context,
    prompt: string,
    reference?: string,
    provider: "kling" | "seedance" | "veo" | "wan" = "wan",
    settings: Omit<VideoGenerationOptions, keyof VideoGenerationSettings> = {},
  ): Promise<string | undefined> {
    const defaults = {
      kling: this.klingOptions,
      seedance: this.seedanceOptions,
      veo: this.veoOptions,
      wan: this.wanOptions,
    }[provider];
    const options = { ...defaults, ...settings };
    try {
      const jobId = await this.createVideoJob(prompt, options, reference);
      const completedJob = await this.waitForCompletion(jobId);
      const filePath = await this.downloadVideo(completedJob, options.filePrefix);

      await ctx.replyWithVideo(new InputFile(filePath), {
        caption: this.generationCaption("📹", options.model, completedJob.usage?.cost),
        supports_streaming: true,
      });

      return filePath;
    } catch (error) {
      const message = this.getErrorMessage(error);
      console.error(`[${options.logPrefix}]`, message);
      const reason = message.startsWith("No endpoints found for ")
        ? `OpenRouter не нашёл доступного провайдера для этой модели.\n${message}`
        : message;
      await ctx.reply(`❌ Ошибка генерации видео (${options.model}):\n${reason}`);
    }
  }

  private async createVideoJob(
    prompt: string,
    options: VideoGenerationOptions,
    reference?: string,
  ): Promise<string> {
    const frameImages = [];
    if (reference) {
      frameImages.push({
        type: "image_url",
        image_url: { url: reference },
        frame_type: "first_frame",
      });
    }
    if (options.lastFrame) {
      frameImages.push({
        type: "image_url",
        image_url: { url: options.lastFrame },
        frame_type: "last_frame",
      });
    }

    const { data } = await this.client.post<VideoJob>("/videos", {
      model: options.model,
      prompt,
      duration: options.duration,
      aspect_ratio: options.aspectRatio ?? (reference ? undefined : "16:9"),
      resolution: options.resolution ?? "720p",
      generate_audio: options.generateAudio ?? false,
      seed: options.seed,
      frame_images: frameImages.length ? frameImages : undefined,
    });

    if (!data.id) throw new Error("OpenRouter не вернул ID задачи");
    return data.id;
  }

  private async waitForCompletion(jobId: string): Promise<VideoJob> {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      await delay(5_000);
      const { data } = await this.client.get<VideoJob>(`/videos/${jobId}`);

      if (data.status === "completed") return data;
      if (data.status === "failed") throw new Error(JSON.stringify(data.error));
    }

    throw new Error("Превышено время ожидания генерации");
  }

  private async downloadVideo(job: VideoJob, filePrefix: string): Promise<string> {
    if (!job.id) throw new Error("У готового видео отсутствует ID задачи");

    await mkdir(this.mediaDirectory, { recursive: true });

    const filePath = path.join(this.mediaDirectory, `${filePrefix}_${job.id}_${Date.now()}.mp4`);
    const videoUrl = job.unsigned_urls?.[0] ?? `/videos/${job.id}/content`;
    const response = await this.client.get<NodeJS.ReadableStream>(videoUrl, {
      responseType: "stream",
    });

    await pipeline(response.data, createWriteStream(filePath));
    console.log(`Видео сохранено: ${filePath}`);
    return filePath;
  }

  private generationCaption(emoji: string, model: string, cost: number | null | undefined): string {
    const price =
      typeof cost === "number" && Number.isFinite(cost)
        ? `${cost.toLocaleString("ru-RU", { maximumSignificantDigits: 12 })} USD`
        : "OpenRouter не сообщил цену.";
    return `${emoji} Готово!\nМодель: ${model}\nСтоимость: ${price}`;
  }

  private getErrorMessage(error: unknown): string {
    if (axios.isAxiosError<{ error?: { message?: string } }>(error)) {
      return error.response?.data?.error?.message ?? error.message;
    }

    return error instanceof Error ? error.message : "Неизвестная ошибка";
  }
}

export const openRouterAI = new OpenRouterAI();
