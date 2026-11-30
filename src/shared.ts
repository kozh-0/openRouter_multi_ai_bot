import { InlineKeyboard } from "grammy";

export const MODE_LABELS = { video: "📹 Видео", image: "🖼 Фото" };

export const MENU_KEYBOARD = new InlineKeyboard()
  .text(MODE_LABELS.video, "menu:video")
  .text(MODE_LABELS.image, "menu:image")
  .row()
  .text("About ℹ️", "menu:about")
  .text("Отмена 🚫", "menu:cancel");

export const ABOUT_KEYBOARD = new InlineKeyboard().text("<- Назад", "menu:back");
