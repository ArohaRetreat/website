const [registry, cases] = await Promise.all([
  fetch('./sources.json').then((response) => response.json()),
  fetch('./evaluation.json').then((response) => response.json()),
]);
const previewOrigin = 'https://aroha-retreat-preprod.web.app';
const dialog = document.querySelector('dialog');
const form = dialog.querySelector('form');
const input = dialog.querySelector('input');
const transcript = dialog.querySelector('.transcript');
const suggestions = dialog.querySelector('.suggestions');
const messages = dialog.querySelector('.messages');
const status = dialog.querySelector('[data-status]');
const submit = form.querySelector('button');
const casesById = new Map(cases.map((fixture) => [fixture.id, fixture]));
let opener;
let pending;
let lastTopic;

function updatePage() {
  const map = location.hash === '#map';
  document.querySelector('h1').textContent = map ? 'Find your way around the farm' : 'Plan a visit to Aroha';
  const link = document.querySelector('.primary-link');
  link.textContent = map ? 'Open the Living Map' : 'Check dates and prices';
  link.href = previewOrigin + (map ? '/map/' : '/book/');
  for (const tab of document.querySelectorAll('nav a')) {
    tab.removeAttribute('aria-current');
    if (tab.hash === (map ? '#map' : '#home')) tab.setAttribute('aria-current', 'page');
  }
}

function linkTo(id) {
  const entry = registry.sources[id];
  const link = document.createElement('a');
  link.href = previewOrigin + entry.path;
  link.textContent = entry.label;
  return link;
}

function addAnswer(fixture) {
  const reply = document.createElement('div');
  reply.className = 'reply';
  const text = document.createElement('p');
  text.textContent = fixture.answer;
  reply.append(text);
  const destinations = fixture.id === 'unavailable' ? ['packages', 'book', 'contact'] : [fixture.destination, ...fixture.sources];
  for (const destination of new Set(destinations)) reply.append(linkTo(destination));
  transcript.append(reply);
  messages.scrollTop = messages.scrollHeight;
}

function fixtureFor(question) {
  const normalized = question.toLowerCase().trim().replace(/[?!.]+$/u, '');
  const match = cases.find((fixture) => !fixture.snapshot && !fixture.condition &&
    (!fixture.priorTopic || fixture.priorTopic === lastTopic) &&
    fixture.question.toLowerCase().replace(/[?!.]+$/u, '') === normalized);
  if (match) return match;
  if (/[¿¡\p{Script=Kannada}\p{Script=Devanagari}]/u.test(question)) return casesById.get('unsupported');
  return { ...casesById.get('ambiguity'), answer: 'This preview uses scripted answers. Try a suggested question, or open the contact page to ask the hosts.' };
}

function ask(question) {
  if (pending || !question.trim()) return;
  const entry = document.createElement('p');
  entry.className = 'user-message';
  entry.textContent = question;
  transcript.append(entry);
  input.value = '';
  const scenario = document.querySelector('#scenario').value;
  status.textContent = scenario === 'slow' ? 'Taking a little longer…' : 'Finding an answer…';
  submit.disabled = true;
  messages.scrollTop = messages.scrollHeight;
  pending = setTimeout(() => {
    const fixture = scenario === 'unavailable' ? casesById.get(scenario) : fixtureFor(question);
    addAnswer(fixture);
    lastTopic = fixture.id;
    status.textContent = '';
    submit.disabled = false;
    pending = undefined;
  }, scenario === 'slow' ? 2400 : 300);
}

for (const id of ['day', 'pool', 'library', 'directions']) {
  const { question } = casesById.get(id);
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = question;
  button.addEventListener('click', () => ask(question));
  suggestions.append(button);
}

updatePage();
addEventListener('hashchange', updatePage);
document.querySelector('[data-open]').addEventListener('click', (event) => {
  opener = event.currentTarget;
  dialog.showModal();
  dialog.querySelector('h2').focus();
});
dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  clearTimeout(pending);
  pending = undefined;
  lastTopic = undefined;
  transcript.replaceChildren();
  status.textContent = '';
  form.reset();
  submit.disabled = false;
  opener?.focus();
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
  ask(input.value);
});
