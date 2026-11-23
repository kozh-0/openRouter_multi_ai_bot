import axios, { type AxiosInstance } from "axios";
import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { InputFile, type Context } from "grammy";

type VideoJob = {
  id?: string;
  status?: "completed" | "failed" | string;
  error?: unknown;
  unsigned_urls?: string[];
};

type VideoGenerationOptions = {
  model: string;
  duration: number;
  filePrefix: string;
  logPrefix: string;
};

class OpenRouterAI {
  private readonly client: AxiosInstance;
  private readonly defaultKlingModel = "kwaivgi/kling-v3.0-std";
  private readonly seedanceModel = "bytedance/seedance-2.5";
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

  /** 50р за 5 секунд */
  public async generateKlingVideo(ctx: Context, prompt: string): Promise<string> {
    return this.generateVideo(ctx, prompt, {
      model: this.defaultKlingModel,
      duration: 5,
      filePrefix: "kling",
      logPrefix: "Kling",
    });
  }
  /** ДОРОГО 100р за 5 секунд */
  public async generateSeedanceVideo(ctx: Context, prompt: string): Promise<string> {
    return this.generateVideo(ctx, prompt, {
      model: this.seedanceModel,
      duration: 5,
      filePrefix: "seedance",
      logPrefix: "Seedance",
    });
  }

  private async generateVideo(
    ctx: Context,
    prompt: string,
    options: VideoGenerationOptions,
  ): Promise<string> {
    try {
      const job = await this.createVideoJob(prompt, options);
      console.log("job", job);

      const completedJob = await this.waitForCompletion(job.id);
      console.log("completedJob", completedJob);

      const filePath = await this.downloadVideo(completedJob, options.filePrefix);
      console.log("filePath", filePath);

      await ctx.replyWithVideo(new InputFile(filePath), {
        caption: `🎬 Готово!\nМодель: ${options.model}\nПромпт: ${prompt}`,
        supports_streaming: true,
      });

      return filePath;
    } catch (error) {
      console.error(`[${options.logPrefix}]`, error);
      await ctx.reply(`❌ Ошибка генерации видео:\n${this.getErrorMessage(error)}`);
      throw error;
    }
  }

  private async createVideoJob(
    prompt: string,
    options: VideoGenerationOptions,
  ): Promise<{ id: string }> {
    const response = await this.client.post<VideoJob>("/videos", {
      model: options.model,
      prompt,
      duration: options.duration,
      aspect_ratio: "16:9",
      resolution: "720p",
      audio: false,
    });

    if (!response.data.id) throw new Error("OpenRouter не вернул ID задачи");
    return { id: response.data.id };
  }

  private async waitForCompletion(jobId: string): Promise<VideoJob> {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      await this.sleep(5_000);
      const response = await this.client.get<VideoJob>(`/videos/${jobId}`);

      if (response.data.status === "completed") return response.data;
      if (response.data.status === "failed") throw new Error(JSON.stringify(response.data.error));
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

  private sleep(milliseconds: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
  }

  private getErrorMessage(error: unknown): string {
    if (axios.isAxiosError(error)) {
      const responseError = error.response?.data as { error?: { message?: string } } | undefined;
      return responseError?.error?.message ?? error.message;
    }

    return error instanceof Error ? error.message : "Неизвестная ошибка";
  }
}

export const openRouterAI = new OpenRouterAI();
