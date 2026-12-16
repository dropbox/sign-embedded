import { DropboxSign } from '../../src/index';

const form = document.querySelector<HTMLFormElement>('#embed-form')!;
const clientId = document.querySelector<HTMLInputElement>('#client-id')!;
const embedUrl = document.querySelector<HTMLInputElement>('#embed-url')!;
const closeButton = document.querySelector<HTMLButtonElement>('#close')!;
const status = document.querySelector<HTMLParagraphElement>('#status')!;

clientId.defaultValue = localStorage.getItem('clientId') ?? '';

let embedded: DropboxSign<string> | undefined;

const setStatus = (message: string) => {
  status.textContent = message;
};

form.addEventListener('submit', (event) => {
  localStorage.setItem('clientId', clientId.value);
  event.preventDefault();

  try {
    embedded?.close();
    embedded = new DropboxSign({ clientId: clientId.value.trim(), logLevel: 'info' });

    embedded.on('open', () => {
      closeButton.disabled = false;
      setStatus('Open');
    });

    embedded.on('ready', () => setStatus('Ready'));
    embedded.on('error', ({ code }) => setStatus(`Error: ${code}`));
    embedded.on('close', () => {
      closeButton.disabled = true;
      setStatus('Closed');
    });

    embedded.open(embedUrl.value.trim(), { testMode: true });
  } catch (error) {
    setStatus(error instanceof Error ? error.message : String(error));
  }
});

closeButton.addEventListener('click', () => embedded?.close());
