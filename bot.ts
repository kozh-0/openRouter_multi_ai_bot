import "dotenv/config";
import { appendFile } from "node:fs/promises";
import { Bot, session, type Context } from "grammy";
import type { GenerationMode } from "./src/generated/prisma/client.js";
import { prisma } from "./src/database.js";
import { registerBotHandlers, type BotContext, type SessionData } from "./src/botInteractor.js";
import { ABOUT_KEYBOARD, MODE_LABELS, menuKeyboard } from "./src/shared.js";

// Проверка наличия токена
const token = process.env.TG_TOKEN;
if (!token) throw new Error("TG_TOKEN не найден в файле .env");

// Инициализация бота
const bot = new Bot<BotContext>(token);
const menuText = (mode: GenerationMode) =>
  `Генерирую: ${MODE_LABELS[mode]}.\nНажми на кнопку режима, чтобы переключиться.`;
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
    initial: (): SessionData => ({}),
    getSessionKey: (ctx) => ctx.from?.id.toString(),
  }),
);

bot.use(async (ctx, next) => {
  if (ctx.from) {
    const telegramId = BigInt(ctx.from.id);
    const profile = {
      username: ctx.from.username ?? null,
      firstName: Array.from(ctx.from.first_name).slice(0, 50).join(""),
      lastName: ctx.from.last_name
        ? Array.from(ctx.from.last_name).slice(0, 50).join("")
        : null,
    };
    ctx.dbUser = await prisma.user.upsert({
      where: { telegramId },
      create: { telegramId, ...profile },
      update: profile,
    });
  }
  await next();
});

// Ответ на команду /start
bot.command("start", async (ctx) => {
  await ctx.reply("Привет! Открой /menu, чтобы выбрать, что генерировать.");
  if (!ctx.dbUser) return;
  const mode = ctx.dbUser.generationMode;
  return ctx.reply(menuText(mode), {
    reply_markup: menuKeyboard(mode),
  });
});

bot.command("menu", async (ctx) => {
  if (!(await isAdmin(ctx))) return ctx.reply("❌ Вы не админ 😘");
  if (!ctx.dbUser) return;
  const mode = ctx.dbUser.generationMode;
  return ctx.reply(menuText(mode), {
    reply_markup: menuKeyboard(mode),
  });
});

bot.callbackQuery(/^menu:(toggle|video|image|about|back|cancel)$/, async (ctx) => {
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

  if (!ctx.dbUser) return;
  let mode = ctx.dbUser.generationMode;
  if (action === "video" || action === "image" || action === "toggle") {
    const generationMode = action === "toggle" ? (mode === "video" ? "image" : "video") : action;
    const user = await prisma.user.update({
      where: { id: ctx.dbUser.id },
      data: { generationMode },
    });
    mode = user.generationMode;
  }

  const text = menuText(mode);
  if (ctx.callbackQuery.message?.text !== text)
    await ctx.editMessageText(text, { reply_markup: menuKeyboard(mode) });
});

registerBotHandlers(bot, token, isAdmin);

// Обработка ошибок, чтобы бот не падал при сбоях сети
bot.catch((err) => {
  console.error("Ошибка в работе бота:", err);
});

// Запуск бота (режим long polling)
bot.start();
console.log("Бот запущен...");
