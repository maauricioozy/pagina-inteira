<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/cover-dark.png">
    <img src="docs/cover-light.png" alt="Página Inteira. The whole page in a single image.">
  </picture>
</p>

A Chrome extension that captures a whole page, top to bottom, as an image or a PDF. It is for anyone who needs to keep or show an entire page without stitching screenshots by hand. The interface is in Brazilian Portuguese, and the name means "full page".

<p>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-0f7b6c?style=flat-square" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/Chrome%20141%20or%20newer-141416?style=flat-square" alt="Chrome 141 or newer">
  <a href="https://github.com/maauricioozy/pagina-inteira/releases/latest"><img src="https://img.shields.io/github/v/release/maauricioozy/pagina-inteira?style=flat-square&label=version&color=0f7b6c" alt="Latest version"></a>
  <a href="https://github.com/maauricioozy/pagina-inteira/actions/workflows/testes.yml"><img src="https://img.shields.io/github/actions/workflow/status/maauricioozy/pagina-inteira/testes.yml?branch=main&style=flat-square&label=tests&color=0f7b6c" alt="Test status"></a>
</p>

**[Download](https://github.com/maauricioozy/pagina-inteira/releases/latest/download/pagina-inteira.zip)** · **[Install](#install)** · **[How to use](#how-to-use)** · **[Português](README.md)**

<p align="center">
  <img src="docs/demo.gif" alt="One click on the icon, the page scrolls by itself and the full image opens in another tab. One more click saves the PDF.">
</p>

<p align="center"><sub>Recorded in a test Chrome, in real time. The shop was made up for the demo, and the pointer and captions were drawn in editing.</sub></p>

## What it does

### Captures what doesn't fit on the screen

One click, and the extension scrolls the page, waits for each part to show up and joins everything. Headers, menus and buttons that follow the scroll appear only once, in the right place.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/telas/inteira-escuro.png">
  <img src="docs/telas/inteira-claro.png" alt="On the left, the part of the page that fits on the screen. On the right, the image the extension delivers, with the page from top to bottom.">
</picture>

### Works in apps that scroll on the inside

In dashboards, chats and internal systems, the window stays still and only the middle scrolls. The extension finds that part and joins it all, keeping the top bar and the menu.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/telas/aplicativo-escuro.png">
  <img src="docs/telas/aplicativo-claro.png" alt="On the left, an orders dashboard showing only the first rows. On the right, the image with all 32 orders.">
</picture>

### Shows progress and lets you stop

The small window tells you how far it has got. **Parar aqui** (stop here) hands over what was captured so far, and **Cancelar** (cancel) puts the page back as it was. You can also switch tabs: the capture goes on.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/telas/janelinha-escuro.png">
  <img src="docs/telas/janelinha-claro.png" alt="The extension's small window during a capture, with the percentage and the stop and cancel buttons, and then with the cancelled message.">
</picture>

### Opens a result that is ready to use

The image opens in another tab. Copy it, download it as PNG or create the PDF. If something was left out, the screen says what.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/telas/resultado-escuro.png">
  <img src="docs/telas/resultado-claro.png" alt="Result screen, with the copy, PDF and image buttons above the captured page.">
</picture>

### Makes PDFs that don't cut through a line

Pages come out in A4, and each break falls in the gap between lines of text and between pictures.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/telas/pdf-escuro.png">
  <img src="docs/telas/pdf-claro.png" alt="The A4 pages of the PDF side by side, each break between one block and the next.">
</picture>

## Install

You need Chrome 141 or newer, on Windows. No account or administrator password needed.

1. Download [pagina-inteira.zip](https://github.com/maauricioozy/pagina-inteira/releases/latest/download/pagina-inteira.zip).
2. Right-click the file, choose **Extract All** and keep the folder somewhere permanent, such as **Documents**. Chrome runs the extension straight from it, so don't delete or move it later.
3. In Chrome, type `chrome://extensions` in the address bar and press Enter.
4. Turn on **Developer mode**, in the top right corner, and leave it on.
5. Click **Load unpacked** and pick the `extensao` folder, inside the one you extracted.
6. Look for the Página Inteira icon next to the address bar. If it is not there, click the puzzle piece and then its pin.

> [!NOTE]
> Why Developer mode? The extension is not in the Chrome Web Store yet, and Chrome only accepts an extension from a folder with this mode on. If you turn it off, the extension stops.

### Update and uninstall

- **Update:** download the new version, extract it over the old folder and click the reload button on the Página Inteira card, in `chrome://extensions`. Open result tabs will close, so download what you want to keep first.
- **Uninstall:** in `chrome://extensions`, click **Remove** and delete the folder. Whatever you saved in `Downloads\Página Inteira` stays there.

## How to use

| You want to | Do this |
|---|---|
| Capture the page | Click the icon or press `Alt+Shift+F` |
| Keep working while it captures | Switch tabs or close the small window |
| Keep only what was captured so far | **Parar aqui** |
| Give up | **Cancelar**, or `Esc` on the page |
| Save as PNG | **Baixar imagem** or `Ctrl+S`. It goes to `Downloads\Página Inteira` |
| Save as PDF | **Baixar PDF** |
| Paste into another program | **Copiar** or `Ctrl+C`, then `Ctrl+V` |
| Redo a page that came out odd | **Saiu errado? Capturar sem rolar** |
| Change the shortcut | Open `chrome://extensions/shortcuts` |
| Capture a file from your computer | In `chrome://extensions`, **Details** on Página Inteira, turn on **Allow access to file URLs** |
| Use it in an incognito window | In the same place, turn on **Allow in Incognito** |

## Privacy

- **Nothing leaves your computer.** There is no server, sign-up or analytics, and the extension's own configuration file forbids it from talking to the internet. An automated test checks this.
- It only sees the tab where you clicked the icon, and only after the click.
- The five most recent captures are kept inside Chrome for up to seven days, so the result screen can open again. Removing the extension deletes them.
- What you capture in an incognito window is not kept in the regular profile.

### Why it asks for each permission

| Permission | What it is for | What Chrome warns |
|---|---|---|
| `activeTab` | See the tab you clicked on, and only that one | Nothing |
| `scripting` | Scroll the page, hide the repeated header and put everything back | Nothing |
| `downloads` | Save to the `Página Inteira` folder and know whether the file reached the disk | "Manage your downloads" |
| `debugger` | Take pictures fast, even with the tab behind another one | "Access the page debugger backend" and "Read and change all your data on all websites" |

> [!IMPORTANT]
> The `debugger` warning looks scary, and rightly so. In the wrong hands, this permission gives access to everything a page shows. Here it takes the picture: Chrome's regular way allows only two per second and stops when you switch tabs. The same test page took 2.5 s with it and 7.7 s without. While it captures, Chrome shows a bar at the top saying that Página Inteira started debugging this browser. The bar goes away at the end.

If you would rather not grant it, remove `"debugger"` from the list in `extensao/manifest.json` before installing. The extension still works, more slowly and only with the tab in front.

## Limits

What it doesn't do:

- On Chrome's own pages, in the extension store and on a PDF opened in the browser, it saves only the part on the screen, and says so. In those cases, wait for the image to open before switching tabs.
- Frames from another site, maps and editors that draw their own screen come out as they are showing.
- A photo, video or drawing pinned behind the whole page repeats on every screen. The content comes out complete.
- Text in the PDF is an image: you can't select or search it.
- An endless page stops at 120,000 pixels, with a notice. A very tall page is split into images of up to 16,000 pixels that fit together.
- A minimized window pauses the capture until you open it again, because Chrome doesn't draw minimized pages.
- With the computer at its limit, rendering a video for example, keep the page in front. Chrome gives a background tab almost no processor time, and the capture can take very long or stop with a notice.
- A click while the page is still blank has to be repeated once it shows up. That is a Chrome rule.
- A bar that the site only creates or shows after the click can be missing from the image, with no notice. Wait for the page to finish opening.
- With little free memory, it hands over what fit and says so. If far too little is left, Chrome drops the capture, and the page goes back to normal. A 90,000-pixel page needs about 330 MB with Windows at 100% and 820 MB at 200%.

What was not tested:

- Gmail, Notion and WhatsApp Web with an account open. What was tested: pages of our own with the same structure, and public sites without signing in.
- Mac, Linux and Windows 10. The tests ran on Windows 11, with versions 141 and 161 of the browser.
- Edge, Brave, Opera and other browsers with the same engine.

## Common questions

<details>
<summary><b>Do I need to know how to code?</b></summary>

No. Download, extract and load the folder in Chrome.
</details>

<details>
<summary><b>I clicked and nothing happened.</b></summary>

Wait for the page to show up and click again. Pages that were already open before you installed or updated the extension also work, without reloading them.

Just replaced the files with a new version? Click the reload button on the Página Inteira card, in `chrome://extensions`.
</details>

<details>
<summary><b>How long does it take?</b></summary>

On the test computer, a five-screen page took 2 seconds and a hundred-screen page took 5. Real sites usually take longer, because it waits for the images to arrive from the internet: from 2 to 26 seconds on the eleven that were measured.
</details>

<details>
<summary><b>Why did the image come out in parts?</b></summary>

Images taller than 16,000 pixels fail to open in some programs. Above that the extension splits the page, and the parts fit together with nothing missing or repeated. The PDF is a single file.
</details>

<details>
<summary><b>The capture came out wrong. Now what?</b></summary>

Click **Saiu errado? Capturar sem rolar** (came out wrong? capture without scrolling) on the result screen. This mode shifts the page instead of scrolling it, which solves sites that interfere with scrolling. If it is still wrong, [tell us about it](https://github.com/maauricioozy/pagina-inteira/issues/new/choose) with the page address, if it is public, and your Chrome version. Don't send images with personal data.
</details>

## For developers

Plain JavaScript, no libraries and no build step.

```text
extensao/            the extension, ready to load in Chrome
  inicio-*.js        where Chrome starts. The name carries the version, so Chrome never keeps the old code
  background.js      handles the click, queues captures and opens the result
  captura.js         the capture from start to finish: scroll, shoot, check and repeat if something changed
  pagina.js          what runs inside the page: finds what scrolls, pins what repeats and puts everything back
  motores.js         the two ways of taking pictures, with and without the debugger
  costura.js         stitches the pictures pixel by pixel
  pdf.js             builds the PDF
  banco.js           keeps the recent captures
  popup.*, viewer.*  the small window and the result screen
testes/              the tests and the pages they use
docs/                the images on this page and third-party licenses
```

Each picture is taken before the page finishes loading and checked afterwards. If something changed on that screen, it is taken again. That is what keeps the capture fast without losing images that arrive late.

### Tests

They need Node 20.11 or newer, and were run with 26. They open a separate Chromium with a temporary profile and never touch your Chrome.

```powershell
cd testes
npm install
npm run preparar
npm test
```

There are 197 tests. Every test page carries a colored ruler that stores the number of each row, and the test reads the captured image to find rows that are missing, repeated or blurred. `npm run paginas` serves those pages at `http://127.0.0.1:8123`, so you can repeat any case by hand.

Want to improve something? Start with [CONTRIBUTING.md](.github/CONTRIBUTING.md). Found a security flaw? See [SECURITY.md](.github/SECURITY.md).

## License and credits

Open source under the [MIT license](LICENSE): use it, change it and share it, keeping the copyright notice. The extension carries no third-party code, fonts or images. The tests use Playwright, and the details are in [LICENCAS-DE-TERCEIROS.md](docs/LICENCAS-DE-TERCEIROS.md). This project is not affiliated with Google.

Made by Maurício Ribeiro.

<!-- outros-projetos -->
## Other projects

All free and open source. The apps speak Portuguese.

<table>
<tr>
<td width="50%"><a href="https://github.com/maauricioozy/caneta-de-tela"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/caneta-de-tela/main/docs/cover-dark.png"><img src="https://raw.githubusercontent.com/maauricioozy/caneta-de-tela/main/docs/cover-light.png" alt="Caneta de tela: Draw, explain and copy anything on your screen."></picture></a></td>
<td width="50%"><a href="https://github.com/maauricioozy/voz-local"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/voz-local/main/docs/cover-dark.png"><img src="https://raw.githubusercontent.com/maauricioozy/voz-local/main/docs/cover-light.png" alt="Voz Local: Speak. The text shows up where your cursor is."></picture></a></td>
</tr>
<tr>
<td width="50%"><a href="https://github.com/maauricioozy/limites-das-ias"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/limites-das-ias/main/docs/cover-dark.png"><img src="https://raw.githubusercontent.com/maauricioozy/limites-das-ias/main/docs/cover-light.png" alt="Limites das IAs: How much is left on Claude, Codex and Antigravity."></picture></a></td>
<td width="50%"><a href="https://github.com/maauricioozy/dublador-ao-vivo"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/dublador-ao-vivo/main/docs/cover-dark.png"><img src="https://raw.githubusercontent.com/maauricioozy/dublador-ao-vivo/main/docs/cover-light.png" alt="Dublador ao Vivo: The video speaks English. You hear Portuguese."></picture></a></td>
</tr>
<tr>
<td width="50%"><a href="https://github.com/maauricioozy/vigia-de-sites"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/vigia-de-sites/main/docs/cover-dark.png"><img src="https://raw.githubusercontent.com/maauricioozy/vigia-de-sites/main/docs/cover-light.png" alt="Vigia de Sites: Site down? You find out before your customers."></picture></a></td>
<td width="50%"><a href="https://github.com/maauricioozy/kanban-atividades"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/kanban-atividades/main/docs/cover-dark.png"><img src="https://raw.githubusercontent.com/maauricioozy/kanban-atividades/main/docs/cover-light.png" alt="Kanban de atividades: Everything you need to do, on one single board."></picture></a></td>
</tr>
<tr>
<td width="50%"><a href="https://github.com/maauricioozy/invictus-prospect-template"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/invictus-prospect-template/main/docs/cover-dark.png"><img src="https://raw.githubusercontent.com/maauricioozy/invictus-prospect-template/main/docs/cover-light.png" alt="Prospecção B2B (Invictus): A list of local businesses, ready to call."></picture></a></td>
<td width="50%"><a href="https://github.com/maauricioozy/negativacao-ia"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/negativacao-ia/main/docs/cover-dark.png"><img src="https://raw.githubusercontent.com/maauricioozy/negativacao-ia/main/docs/cover-light.png" alt="Negativação IA: Wasteful search terms leave your ads with your ok."></picture></a></td>
</tr>
<tr>
<td width="50%"><a href="https://github.com/maauricioozy/agent-skills-ptbr"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/agent-skills-ptbr/main/docs/cover-dark.png"><img src="https://raw.githubusercontent.com/maauricioozy/agent-skills-ptbr/main/docs/cover-light.png" alt="Skills em português: Ready-made methods that help your agent work better."></picture></a></td>
</tr>
</table>
<!-- fim-outros-projetos -->
