import { DropboxSign } from '../../src/index';

const form = document.querySelector<HTMLFormElement>('#embed-form')!;
const clientId = document.querySelector<HTMLInputElement>('#client-id')!;
const embedUrl = document.querySelector<HTMLInputElement>('#embed-url')!;
const closeButton = document.querySelector<HTMLButtonElement>('#close')!;
const status = document.querySelector<HTMLParagraphElement>('#status')!;

clientId.defaultValue = localStorage.getItem('clientId') ?? '';

const client = new DropboxSign({ testMode: true });

client.on('open', () => {
  closeButton.disabled = false;
  status.textContent = 'Open';
});
client.on('ready', () => {
  status.textContent = 'Ready';
});
client.on('error', ({ code }) => {
  status.textContent = `Error: ${code}`;
});
client.on('close', () => {
  closeButton.disabled = true;
  status.textContent = 'Closed';
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const id = clientId.value.trim();
  localStorage.setItem('clientId', id);

  try {
    client.open(embedUrl.value.trim(), { clientId: id });
    embedUrl.value = '';
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : String(error);
  }
});

closeButton.addEventListener('click', () => client.close());
