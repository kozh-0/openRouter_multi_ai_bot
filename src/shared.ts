import { InlineKeyboard } from "grammy";

export const MODE_LABELS = { video: "📹 Видео", image: "🖼 Фото" };

export const menuKeyboard = (mode: keyof typeof MODE_LABELS) =>
  new InlineKeyboard()
    .text(`Режим: ${MODE_LABELS[mode]}`, "menu:toggle")
    .row()
    .text("About ℹ️", "menu:about")
    .text("Отмена 🚫", "menu:cancel");

export const ABOUT_KEYBOARD = new InlineKeyboard().text("<- Назад", "menu:back");
