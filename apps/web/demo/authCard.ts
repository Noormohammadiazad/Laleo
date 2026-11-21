// SPDX-License-Identifier: GPL-3.0-only

import { MEMORY_AUTH_CODE, MEMORY_AUTH_PASSWORD } from '@laleo/adapter-memory';

import { enter } from './visit';

import './authCard.css';

type Texts = {
  title: string;
  code: string;
  password: string;
  registration: string;
  enter: string;
};

const CODE = '%CODE%';
const PASSWORD = '%PASSWORD%';
const DEFAULT_LANGUAGE = 'en';
const TEXTS: Record<string, Texts> = {
  en: {
    title: 'This is a demo',
    code: `Type any phone number, then the code ${CODE}.`,
    password: `A number that ends in 1 also asks for the password ${PASSWORD}.`,
    registration: 'A number that ends in 2 signs up as someone new.',
    enter: 'Skip to the chats',
  },
  fa: {
    title: 'این نسخه‌ی نمایشی است',
    code: `هر شماره‌ای که خواستید وارد کنید و بعد کد ${CODE} را بزنید.`,
    password: `اگر شماره به ۱ ختم شود، رمز ${PASSWORD} را هم می‌پرسد.`,
    registration: 'اگر به ۲ ختم شود، یک حساب تازه می‌سازد.',
    enter: 'رفتن به گفتگوها',
  },
  ar: {
    title: 'هذه نسخة تجريبية',
    code: `أدخلوا أي رقم هاتف ثم الرمز ${CODE}.`,
    password: `إذا انتهى الرقم بـ 1 فستُطلب أيضاً كلمة المرور ${PASSWORD}.`,
    registration: 'وإذا انتهى بـ 2 فسيُنشأ حساب جديد.',
    enter: 'الانتقال إلى المحادثات',
  },
};

// Tells visitors on the sign-in screens what to type. It lives outside the engine's tree, and its styles show it only
// while those screens are there.
function addAuthCard() {
  const card = document.createElement('aside');
  card.className = 'demo-auth-card';
  document.body.append(card);

  const update = () => {
    const { lang } = document.documentElement;
    const texts = TEXTS[lang] || TEXTS[DEFAULT_LANGUAGE];
    card.lang = TEXTS[lang] ? lang : DEFAULT_LANGUAGE;
    card.dir = 'auto';
    card.ariaLabel = texts.title;
    card.replaceChildren(
      buildElement('h2', 'demo-auth-card-title', texts.title),
      buildLine(texts.code),
      buildLine(texts.password),
      buildLine(texts.registration),
      buildEnterButton(texts.enter),
    );
  };

  update();
  new MutationObserver(update).observe(document.documentElement, { attributeFilter: ['lang'] });
}

function buildLine(template: string) {
  const line = buildElement('p', 'demo-auth-card-line');
  template.split(/(%\w+%)/).forEach((part) => {
    if (part === CODE || part === PASSWORD) {
      const text = part === CODE ? MEMORY_AUTH_CODE : MEMORY_AUTH_PASSWORD;
      const value = buildElement('code', 'demo-auth-card-value', text);
      value.dir = 'ltr';
      line.append(value);
    } else {
      line.append(part);
    }
  });
  return line;
}

function buildEnterButton(text: string) {
  const button = buildElement('button', 'demo-auth-card-button', text);
  button.type = 'button';
  button.addEventListener('click', enter);
  return button;
}

function buildElement<T extends keyof HTMLElementTagNameMap>(tagName: T, className: string, text = '') {
  const element = document.createElement(tagName);
  element.className = className;
  element.textContent = text;
  return element;
}

addAuthCard();
