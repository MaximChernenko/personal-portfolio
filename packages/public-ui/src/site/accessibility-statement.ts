// The accessibility statement's text per Locale (FR-43, story 19.2): the
// target, what is built, the checks that were really done, and the known
// limitations. The site's own words, so not CMS content. Change `UPDATED`
// with every change to the checks or the limitations, and never name a check
// nobody has done. The records are docs/staging-checklist.md ("Keyboard and
// VoiceOver") and docs/public-evidence.md.
import type { Locale } from "@portfolio/contracts";
import type { StatementSection } from "#components/statement-page";

/** The day the statement was last true to the site: year, month, day. */
export const UPDATED = [2026, 12, 31] as const;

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
      "I want everyone to be able to use this site, whatever device, browser or assistive technology they rely on. This statement sets out the standard I work to, what is in place, what has been checked and what is still open.",
    sections: [
      {
        id: "target",
        heading: "Target",
        entries: [
          {
            term: "Standard",
            text: "Web Content Accessibility Guidelines (WCAG) 2.2, level AA.",
          },
          {
            term: "Scope",
            text: "Every public page, in English and Ukrainian, in the dark and the light theme.",
          },
          {
            term: "Status",
            text: "I do not claim full conformance, because the checks are not complete. This is my own assessment; no outside organisation has audited the site.",
          },
        ],
      },
      {
        id: "features",
        heading: "Accessibility features",
        entries: [
          {
            term: "Keyboard",
            text: "Links and controls are built to work with the keyboard alone and show a visible focus indicator. A skip link leads straight to the main content.",
          },
          {
            term: "Structure",
            text: "Headings, landmarks, lists and tables are marked up as such, so that assistive technology can announce them and move between them.",
          },
          {
            term: "Images",
            text: "Images that carry meaning have a text description. Decorative images are hidden from screen readers.",
          },
          {
            term: "Colour",
            text: "Text and control colours are chosen for level AA contrast in both themes. Links in text are underlined, not marked by colour alone.",
          },
          {
            term: "Text and zoom",
            text: "Pages adapt to a width of 320 pixels without sideways scrolling, and to text enlarged to 200 percent.",
          },
          {
            term: "Motion",
            text: "Nothing plays automatically. Animation is brief and is reduced when your system asks for that.",
          },
          {
            term: "Language",
            text: "Every page states its language. English passages on Ukrainian pages are marked as English, so that a screen reader can switch its voice.",
          },
        ],
      },
      {
        id: "checks",
        heading: "What was checked",
        intro:
          "The automated checks ran on the published site with its real content. The keyboard and screen reader checks were done earlier, on pages with test content.",
        entries: [
          {
            term: "Automated",
            text: "31 December 2026: the axe tool found no serious or critical problem on any public page, in either theme. Such tools find only some of the possible problems.",
          },
          {
            term: "Zoom and spacing",
            text: "31 December 2026: automated browser tests found no lost content on any public page at a width of 320 pixels, with text at 200 percent, or with wider text spacing.",
          },
          {
            term: "Keyboard",
            text: "28 December 2026: I went through the main user journeys with the keyboard alone. The accessibility problems I found were fixed.",
          },
          {
            term: "Screen reader",
            text: "28 December 2026: I went through the same journeys with VoiceOver on macOS.",
          },
        ],
      },
      {
        id: "limitations",
        heading: "Known limitations",
        entries: [
          {
            term: "NVDA",
            text: "The site has not been tested with the NVDA screen reader on Windows yet. I plan to do this check after the launch.",
          },
          {
            term: "Repeat checks",
            text: "The interface and the content have changed since the keyboard and VoiceOver checks, and they have not been repeated since.",
          },
          {
            term: "Diagrams",
            text: "Some diagrams are images, so the text inside them does not follow the theme or your text settings.",
          },
          {
            term: "CV",
            text: "The CV is a PDF without accessibility tags, so a screen reader may miss its headings and lists. The Profile and Work pages hold most of the same information.",
          },
          {
            term: "Translation",
            text: "Some detailed project content may be available in English only. Ukrainian pages say so where it begins.",
          },
        ],
      },
      {
        id: "report",
        heading: "Report a problem",
        intro:
          "If something on this site does not work for you, please write to me. These details help me find the problem:",
        entries: [
          {
            term: "Page",
            text: "The address of the page, what you tried to do and what happened.",
          },
          {
            term: "Setup",
            text: "The browser, the device and any assistive technology you use.",
          },
        ],
      },
    ],
  },
  uk: {
    updated: "Останнє оновлення:",
    intro:
      "Я хочу, щоб цим сайтом міг користуватися кожен, незалежно від пристрою, браузера чи допоміжної технології. Тут описано, якого стандарту я дотримуюся, що вже зроблено, що перевірено і що ще залишається.",
    sections: [
      {
        id: "target",
        heading: "Мета",
        entries: [
          {
            term: "Стандарт",
            text: "Настанови з доступності вебвмісту (WCAG) 2.2, рівень AA.",
          },
          {
            term: "Обсяг",
            text: "Усі публічні сторінки, англійською та українською, у темній і світлій темах.",
          },
          {
            term: "Стан",
            text: "Я не заявляю про повну відповідність, бо перевірки ще не завершено. Це моя власна оцінка; жодна стороння організація не перевіряла сайт.",
          },
        ],
      },
      {
        id: "features",
        heading: "Можливості доступності",
        entries: [
          {
            term: "Клавіатура",
            text: "Посилання та елементи керування розраховані на роботу лише з клавіатури й мають видимий індикатор фокуса. Окреме посилання веде одразу до основного вмісту.",
          },
          {
            term: "Структура",
            text: "Заголовки, області сторінки, списки й таблиці розмічено належним чином, щоб допоміжні технології могли їх оголошувати та переходити між ними.",
          },
          {
            term: "Зображення",
            text: "Змістовні зображення мають текстовий опис. Декоративні зображення приховано від програм екранного читання.",
          },
          {
            term: "Колір",
            text: "Кольори тексту й елементів керування дібрано за вимогами рівня AA до контрасту в обох темах. Посилання в тексті підкреслено, а не лише виділено кольором.",
          },
          {
            term: "Текст і масштаб",
            text: "Сторінки пристосовуються до ширини 320 пікселів без горизонтального прокручування та до тексту, збільшеного до 200 відсотків.",
          },
          {
            term: "Рух",
            text: "Нічого не відтворюється автоматично. Анімація коротка й зменшується, якщо цього вимагають налаштування вашої системи.",
          },
          {
            term: "Мова",
            text: "На кожній сторінці вказано її мову. Англійські фрагменти на українських сторінках позначено як англійські, щоб програма екранного читання могла змінити голос.",
          },
        ],
      },
      {
        id: "checks",
        heading: "Що перевірено",
        intro:
          "Автоматичні перевірки виконано на опублікованому сайті з його справжнім вмістом. Перевірки з клавіатурою та програмою екранного читання проведено раніше, на сторінках із тестовим вмістом.",
        entries: [
          {
            term: "Автоматично",
            text: "31 грудня 2026: інструмент axe не виявив серйозних чи критичних проблем на жодній публічній сторінці в жодній із тем. Такі інструменти знаходять лише частину можливих проблем.",
          },
          {
            term: "Масштаб і відступи",
            text: "31 грудня 2026: автоматичні браузерні тести не виявили втрати вмісту на жодній публічній сторінці за ширини 320 пікселів, із текстом, збільшеним до 200 відсотків, чи зі збільшеними відступами в тексті.",
          },
          {
            term: "Клавіатура",
            text: "28 грудня 2026: я пройшов основні сценарії користування лише з клавіатурою. Виявлені проблеми доступності виправлено.",
          },
          {
            term: "Екранне читання",
            text: "28 грудня 2026: я пройшов ті самі сценарії з програмою VoiceOver на macOS.",
          },
        ],
      },
      {
        id: "limitations",
        heading: "Відомі обмеження",
        entries: [
          {
            term: "NVDA",
            text: "Сайт ще не перевірено з програмою екранного читання NVDA у Windows. Я планую виконати цю перевірку після запуску.",
          },
          {
            term: "Повторні перевірки",
            text: "Після перевірок із клавіатурою та VoiceOver інтерфейс і вміст змінилися, і відтоді їх не повторювали.",
          },
          {
            term: "Схеми",
            text: "Деякі схеми є зображеннями, тому текст у них не змінюється разом із темою чи вашими налаштуваннями тексту.",
          },
          {
            term: "CV",
            text: "CV — це PDF без розмітки доступності, тому програма екранного читання може не розпізнати його заголовки та списки. Більшість цих відомостей є на сторінках «Профіль» і «Роботи».",
          },
          {
            term: "Переклад",
            text: "Деякі докладні матеріали про проєкти можуть бути доступні лише англійською. На українських сторінках позначено, де вони починаються.",
          },
        ],
      },
      {
        id: "report",
        heading: "Повідомити про проблему",
        intro:
          "Якщо щось на цьому сайті не працює для вас, будь ласка, напишіть мені. Знайти проблему допоможуть такі відомості:",
        entries: [
          {
            term: "Сторінка",
            text: "Адреса сторінки, що ви намагалися зробити і що сталося.",
          },
          {
            term: "Середовище",
            text: "Браузер, пристрій і допоміжна технологія, якими ви користуєтеся.",
          },
        ],
      },
    ],
  },
};
