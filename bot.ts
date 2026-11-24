import "dotenv/config";
import { Bot } from "grammy";
import { openRouterAI } from "./src/openRouterAi.js";

// Проверка наличия токена
const token = process.env.TG_TOKEN;
if (!token) throw new Error("TG_TOKEN не найден в файле .env");

// Инициализация бота
const bot = new Bot(token);

// Ответ на команду /start
bot.command("start", (ctx) => {
  ctx.reply("Привет! Бот на grammY и TypeScript успешно запущен.");
});

// Генерация и отправка видео в ответ на текстовое сообщение
bot.on("message:text", async (ctx) => {
  console.log("TEXT", ctx.from);

  if (String(ctx.from.id) !== process.env.MY_USER_TG_ID)
    return await ctx.reply("❌ Вы не админ 😘");

  await ctx.reply("🎬 Генерирую видео. Это может занять несколько минут.");
  await openRouterAI.generateKlingVideo(ctx, ctx.message.text);
  // await openRouterAI.generateSeedanceVideo(ctx, ctx.message.text);
});

bot.on("msg:sticker", async (ctx) => {
  console.log("STICKER", ctx.from);
  await ctx.react("👍");
});

// Обработка ошибок, чтобы бот не падал при сбоях сети
bot.catch((err) => {
  console.error("Ошибка в работе бота:", err);
});

// Запуск бота (режим long polling)
bot.start();
console.log("Бот запущен...");
