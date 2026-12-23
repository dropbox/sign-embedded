# Styling the signing UI

[Modal theme](#customize-the-modal) · [Inline sizing](#size-an-inline-workflow) · [CSS variables](#css-variables) · [Selectors](#element-selectors)

Import the default stylesheet once, then load your overrides after it. The JavaScript and
React components use the same styles.

```js
import '@dropbox/sign-embedded/styles.css';
import './signing-theme.css';
```

CSS on your page controls the modal, close button, and iframe background. To change the
colors **inside the signing document**, see [Premium Branding](options.md#premium-branding).

## Customize the modal

The modal mounts in `document.body`. Set variables on `[data-dropbox-sign-container]` or
`:root` so they reach the modal even when your app has its own theme wrapper.

```css
/* signing-theme.css */
[data-dropbox-sign-container] {
  --dropbox-sign-embedded-z-index: 11000;
  --dropbox-sign-embedded-overlay-color: rgb(10 20 40 / 70%);
  --dropbox-sign-embedded-surface-radius: 12px;
  --dropbox-sign-embedded-focus-ring: 0 0 0 3px #2563eb;
}
```

For a dark theme, change the surface and close icon together. The button background,
hover, and pressed colors follow these two values automatically.

```css
@media (prefers-color-scheme: dark) {
  [data-dropbox-sign-container] {
    --dropbox-sign-embedded-surface-color: #20232a;
    --dropbox-sign-embedded-close-color: #fff;
    --dropbox-sign-embedded-iframe-background: #20232a;
  }
}
```

## Size an inline workflow

Set the height on the element passed as `container` in JavaScript, or use `className` or
`style` on `DropboxSignInline`. The iframe fills the container with a minimum height of
400px in the default stylesheet.

```css
.signing-area {
  height: 75vh;
  min-height: 400px;
  --dropbox-sign-embedded-iframe-background: #f0f4ff;
}
```

## CSS variables

The defaults below apply when your page supplies no overrides or Dropbox design tokens.

### Modal and iframe

| Variable                                    | Default                                  | Controls                                                  |
| ------------------------------------------- | ---------------------------------------- | --------------------------------------------------------- |
| `--dropbox-sign-embedded-z-index`           | `9997`                                   | Stacking order of the entire modal.                       |
| `--dropbox-sign-embedded-overlay-color`     | `rgb(0 0 0 / 55%)`                       | Backdrop behind the dialog.                               |
| `--dropbox-sign-embedded-surface-color`     | `#fff`                                   | Dialog background and default close button background.    |
| `--dropbox-sign-embedded-surface-radius`    | `16px`                                   | Corners of the dialog and its iframe.                     |
| `--dropbox-sign-embedded-surface-shadow`    | [Three shadows](#default-surface-shadow) | Dialog box shadow. Set to `none` for a flat surface.      |
| `--dropbox-sign-embedded-iframe-background` | `#f6f6f7`                                | Background visible while the iframe loads, in both modes. |

### Close button

| Variable                                          | Default                                   | Controls                                            |
| ------------------------------------------------- | ----------------------------------------- | --------------------------------------------------- |
| `--dropbox-sign-embedded-close-color`             | `#1a1918`                                 | Color of the × icon.                                |
| `--dropbox-sign-embedded-close-background`        | Surface color                             | Resting background.                                 |
| `--dropbox-sign-embedded-close-hover-background`  | 4% icon color over the resting background | Hover background.                                   |
| `--dropbox-sign-embedded-close-active-background` | 6% icon color over the resting background | Pressed background.                                 |
| `--dropbox-sign-embedded-close-radius`            | `8px`                                     | Button corner radius.                               |
| `--dropbox-sign-embedded-close-shadow`            | `0 4px 12px rgb(0 0 0 / 16%)`             | Button box shadow.                                  |
| `--dropbox-sign-embedded-focus-ring`              | `0 0 0 3px #3080ff`                       | Keyboard focus indicator. Use a visible box shadow. |

### Motion

| Variable                                       | Default                        | Controls                          |
| ---------------------------------------------- | ------------------------------ | --------------------------------- |
| `--dropbox-sign-embedded-enter-duration`       | `300ms`                        | Backdrop fade-in duration.        |
| `--dropbox-sign-embedded-enter-easing`         | `cubic-bezier(0, 0, 0.4, 1)`   | Backdrop fade-in curve.           |
| `--dropbox-sign-embedded-interaction-duration` | `100ms`                        | Close button transition duration. |
| `--dropbox-sign-embedded-interaction-easing`   | `cubic-bezier(0.4, 0, 0.6, 1)` | Close button transition curve.    |

The default stylesheet disables these animations and transitions when the user requests
reduced motion. The pressed button state takes effect immediately.

### Default surface shadow

```css
[data-dropbox-sign-container] {
  --dropbox-sign-embedded-surface-shadow:
    0 10px 40px 20px rgb(0 0 0 / 10%), 0 20px 30px -45px rgb(0 0 0 / 10%),
    0 20px 30px -4px rgb(0 0 0 / 10%);
}
```

## Element selectors

Use these selectors for changes beyond the variables. JavaScript consumers can also
import `signDataAttributes` and `signClassnames` from `@dropbox/sign-embedded`.

| Selector                            | Element                                              |
| ----------------------------------- | ---------------------------------------------------- |
| `[data-dropbox-sign-container]`     | SDK root in either mode.                             |
| `[data-dropbox-sign-iframe]`        | Embedded iframe.                                     |
| `[data-dropbox-sign-modal]`         | Dialog surface.                                      |
| `[data-dropbox-sign-modal-overlay]` | Backdrop.                                            |
| `[data-dropbox-sign-modal-close]`   | Close button, present when `allowCancel` is enabled. |

The modal fills the screen and hides the backdrop and external close button at widths up to
767px, or up to 900px when the viewport aspect ratio is at least 16:9. Your app handles focus
management and Escape. Use the [accessible labels](options.md#accessible-labels) to describe
the dialog, iframe, and close button.

[Getting started](../README.md) · [Options](options.md) · [Events](events.md)
