// The accessibility statement's text per Locale (FR-43, story 19.2): the
// target, the checks that were really done, and the known issues. The site's
// own words, so not CMS content. Change `UPDATED` with every change to the
// checks or the known issues, and never name a check nobody has done.
import type { Locale } from "@portfolio/contracts";
import type { StatementSection } from "#components/statement-page";

/** The day the statement was last true to the site: year, month, day. */
export const UPDATED = [2026, 12, 28] as const;

export interface AccessibilityStatement {
  updated: string;
  intro: string;
  sections: readonly StatementSection[];
}

export const ACCESSIBILITY_STATEMENT: Readonly<
  Record<Locale, AccessibilityStatement>
> = {
  en: {
    updated: "Last updated:",
    intro:
      "Everyone should be able to use this site. This page says what I aim for, how I checked it and what is still open.",
    sections: [
      {
        id: "target",
        heading: "Target",
        paragraphs: [
          "I aim for the Web Content Accessibility Guidelines (WCAG) 2.2, level AA, on every page, in the dark and the light theme, in English and in Ukrainian.",
          "This is my own assessment. No outside organisation has audited the site.",
        ],
      },
      {
        id: "checks",
        heading: "What was checked",
        items: [
          "Automated checks on every kind of page, in both themes. They found no serious problem, but such checks can find only some of the problems there are.",
          "By hand, with the keyboard alone and with the VoiceOver screen reader on macOS.",
          "Narrow screens, 320 pixels wide, and text enlarged to 200 percent.",
        ],
      },
      {
        id: "issues",
        heading: "Known issues",
        items: [
          "The site has not been tested with the NVDA screen reader on Windows yet.",
          "Some project details exist in English only. On Ukrainian pages they are marked as English, for screen readers too.",
        ],
      },
      {
        id: "report",
        heading: "Report a problem",
        paragraphs: [
          "If something does not work for you, please write to me. Tell me the page, and the browser or assistive technology you use.",
        ],
      },
    ],
  },
  uk: {
    updated: "Останнє оновлення:",
    intro:
      "Цим сайтом має бути зручно користуватися кожному. Тут описано, чого я прагну, як це перевірено і що ще не завершено.",
    sections: [
      {
        id: "target",
        heading: "Мета",
        paragraphs: [
          "Я прагну відповідності Настановам з доступності вебвмісту (WCAG) 2.2 рівня AA на кожній сторінці, у темній і світлій темах, англійською та українською.",
          "Це моя власна оцінка. Жодна стороння організація не перевіряла сайт.",
        ],
      },
      {
        id: "checks",
        heading: "Що перевірено",
        items: [
          "Автоматичні перевірки кожного типу сторінок в обох темах. Серйозних проблем вони не виявили, але такі перевірки знаходять лише частину можливих проблем.",
          "Вручну: лише з клавіатури та з програмою екранного читання VoiceOver на macOS.",
          "Вузькі екрани завширшки 320 пікселів і текст, збільшений до 200 відсотків.",
        ],
      },
      {
        id: "issues",
        heading: "Відомі проблеми",
        items: [
          "Сайт ще не перевірено з програмою екранного читання NVDA у Windows.",
          "Деякі подробиці проєктів є лише англійською. На українських сторінках їх позначено як англійські, зокрема для програм екранного читання.",
        ],
      },
      {
        id: "report",
        heading: "Повідомити про проблему",
        paragraphs: [
          "Якщо щось не працює для вас, будь ласка, напишіть мені. Вкажіть сторінку та браузер або допоміжну технологію, якою ви користуєтеся.",
        ],
      },
    ],
  },
};
