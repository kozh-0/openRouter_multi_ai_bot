import "dotenv/config";
import { appendFile } from "node:fs/promises";
import axios from "axios";
import { Bot, session, type Context, type SessionFlavor } from "grammy";
import { openRouterAI } from "./src/openRouterAi.js";
import { ABOUT_KEYBOARD, MENU_KEYBOARD, MODE_LABELS } from "./src/shared.js";

// Проверка наличия токена
const token = process.env.TG_TOKEN;
if (!token) throw new Error("TG_TOKEN не найден в файле .env");

// Инициализация бота
type GenerationMode = "video" | "image";
type SessionData = {
  mode: GenerationMode;
  referencePhoto?: { chatId: number; fileId: string; mode: GenerationMode };
};
type BotContext = Context & SessionFlavor<SessionData>;

const bot = new Bot<BotContext>(token);
const menuText = (mode: GenerationMode) =>
  `Выбранный режим генерации: ${MODE_LABELS[mode]}.\nОтправь промпт или выбери другой режим.`;
const isAdmin = async (ctx: Context): Promise<boolean> => {
  const user = ctx.from;
  if (!user) return false;
  if (String(user.id) === process.env.MY_USER_TG_ID) return true;

  const text = ctx.message?.text ?? ctx.message?.caption;
  if (text !== undefined) {
    const entry = JSON.stringify({
      userId: user.id,
      username: user.username,
      name: [user.first_name, user.last_name].filter(Boolean).join(" "),
      text,
    });
    console.log(entry);
    try {
      await appendFile("users.txt", `${entry}\n`, { encoding: "utf8", mode: 0o600 });
    } catch {
      console.error("Не удалось записать сообщение в users.txt");
    }
  }

  return false;
};

bot.use(
  session({
    initial: (): SessionData => ({ mode: "image" }),
    getSessionKey: (ctx) => ctx.from?.id.toString(),
  }),
);

// Ответ на команду /start
bot.command("start", (ctx) => {
  ctx.reply("Привет! Открой /menu, чтобы выбрать, что генерировать.");
  return ctx.reply(menuText(ctx.session.mode), {
    reply_markup: MENU_KEYBOARD,
  });
});

bot.command("menu", async (ctx) => {
  if (!(await isAdmin(ctx))) return ctx.reply("❌ Вы не админ 😘");
  return ctx.reply(menuText(ctx.session.mode), {
    reply_markup: MENU_KEYBOARD,
  });
});

bot.callbackQuery(/^menu:(video|image|about|back|cancel)$/, async (ctx) => {
  if (!(await isAdmin(ctx))) {
    await ctx.answerCallbackQuery({ text: "❌ Вы не админ 😘", show_alert: true });
    return;
  }

  const action = ctx.match[1];
  await ctx.answerCallbackQuery();

  if (action === "cancel") return await ctx.deleteMessage();

  if (action === "about")
    return await ctx.editMessageText(
      "Я генерирую видео и картинки по текстовому описанию через OpenRouter. Выбери режим в /menu и отправь промпт.",
      { reply_markup: ABOUT_KEYBOARD },
    );

  if (action === "video" || action === "image") ctx.session.mode = action;

  const text = menuText(ctx.session.mode);
  if (ctx.callbackQuery.message?.text !== text)
    await ctx.editMessageText(text, { reply_markup: MENU_KEYBOARD });
});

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
  const { mode } = ctx.session;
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

  if (ctx.session.mode === "image") {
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

// Обработка ошибок, чтобы бот не падал при сбоях сети
bot.catch((err) => {
  console.error("Ошибка в работе бота:", err);
});

// Запуск бота (режим long polling)
bot.start();
console.log("Бот запущен...");
