import axios from "axios";
import { type Bot, type Context, type SessionFlavor } from "grammy";
import type { GenerationMode, User } from "./generated/prisma/client.js";
import { openRouterAI } from "./openRouterAi.js";

export type SessionData = {
  referencePhoto?: { chatId: number; fileId: string; mode: GenerationMode };
};
export type BotContext = Context & SessionFlavor<SessionData> & { dbUser?: User };

export function registerBotHandlers(
  bot: Bot<BotContext>,
  token: string,
  isAdmin: (ctx: Context) => Promise<boolean>,
): void {
  async function generateFromPhoto(
    ctx: BotContext,
    fileId: string,
    prompt: string,
    mode: GenerationMode,
  ) {
    await ctx.reply(
      mode === "video"
        ? "📹 Анимирую фото. Это может занять несколько минут."
        : "🖼 Генерирую картинку по фото.",
    );
    let reference: string;
    try {
      const file = await ctx.api.getFile(fileId);
      if (!file.file_path) throw new Error("Telegram не вернул путь к фото");
      const { data } = await axios.get<ArrayBuffer>(
        `https://api.telegram.org/file/bot${token}/${file.file_path}`,
        { responseType: "arraybuffer", timeout: 30_000 },
      );
      reference = `data:image/jpeg;base64,${Buffer.from(data).toString("base64")}`;
    } catch {
      await ctx.reply("❌ Не удалось загрузить фото из Telegram. Отправь его ещё раз.");
      return;
    }
    if (mode === "video") return await openRouterAI.generateVideo(ctx, prompt, reference);

    await openRouterAI.generateImage(ctx, prompt, reference);
  }

  bot.on("message:photo", async (ctx) => {
    if (!(await isAdmin(ctx))) return ctx.reply("❌ Вы не админ 😘");

    const photo = ctx.message.photo.at(-1);
    if (!photo) return;

    const prompt = ctx.message.caption?.trim();
    if (!ctx.dbUser) return;
    const mode = ctx.dbUser.generationMode;
    if (prompt) {
      delete ctx.session.referencePhoto;
      await generateFromPhoto(ctx, photo.file_id, prompt, mode);
      return;
    }

    ctx.session.referencePhoto = { chatId: ctx.chat.id, fileId: photo.file_id, mode };
    await ctx.reply(
      mode === "video"
        ? "Фото получено. Следующим сообщением опиши, что должно происходить в видео."
        : "Фото получено. Следующим сообщением опиши, какую картинку хочешь получить.",
    );
  });

  bot.on("message:text", async (ctx) => {
    if (!(await isAdmin(ctx))) return await ctx.reply("❌ Вы не админ 😘");

    const photo = ctx.session.referencePhoto;
    if (photo?.chatId === ctx.chat.id) {
      const prompt = ctx.message.text.trim();
      if (!prompt) return ctx.reply("Добавь текстовый промпт к фото.");

      delete ctx.session.referencePhoto;
      await generateFromPhoto(ctx, photo.fileId, prompt, photo.mode);
      return;
    }

    if (ctx.dbUser?.generationMode === "image") {
      await ctx.reply("🖼 Генерирую картинку.");
      await openRouterAI.generateImage(ctx, ctx.message.text);
      return;
    }

    await ctx.reply("🎬 Генерирую видео. Это может занять несколько минут.");
    await openRouterAI.generateVideo(ctx, ctx.message.text);
  });

  bot.on("msg:sticker", async (ctx) => {
    await ctx.react("👍");
  });
}
