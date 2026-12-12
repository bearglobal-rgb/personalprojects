import { enhanceSelect } from './custom-select.js';

// No delivery endpoint is connected. Keep this form a non-submitting preview.
const form = document.querySelector('#contact-form');
form.addEventListener('submit', event => event.preventDefault());

const select = form.elements.topic;
const topic = new URLSearchParams(location.search).get('topic');
if (Array.from(select.options).some(option => option.value === topic)) select.value = topic;

// Reserve room for the longest label when the field wraps on narrow screens.
enhanceSelect(select, 'topic', select.querySelector('[value="member-support"]'));
