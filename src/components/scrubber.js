// A play/pause slider over a list of values, usable with view(). After
// Mike Bostock's Scrubber pattern on Observable.
import { html } from "htl";

export function scrubber(values, { format = (v) => v, delay = 400, autoplay = false, loop = false, label = "" } = {}) {
  values = Array.from(values);
  const form = html`<form class="scrubber">
    <button name="b" type="button">▶ Play</button>
    <button name="s" type="button" title="Step">Step ›</button>
    <label><span class="scrubber-label">${label}</span>
      <input name="i" type="range" min="0" max=${values.length - 1} value="0" step="1">
      <output name="o"></output>
    </label>
  </form>`;
  let timer = null;
  const set = (i) => {
    form.i.valueAsNumber = i;
    form.value = values[i];
    form.o.value = format(values[i], i, values);
    form.dispatchEvent(new CustomEvent("input", { bubbles: true }));
  };
  const stop = () => {
    clearInterval(timer);
    timer = null;
    form.b.textContent = "▶ Play";
  };
  const tick = () => {
    if (!form.isConnected && timer) return stop();
    let i = form.i.valueAsNumber + 1;
    if (i >= values.length) {
      if (!loop) return stop();
      i = 0;
    }
    set(i);
  };
  const start = () => {
    if (form.i.valueAsNumber >= values.length - 1) set(0);
    form.b.textContent = "❚❚ Pause";
    timer = setInterval(tick, delay);
  };
  form.b.onclick = () => (timer ? stop() : start());
  form.s.onclick = () => {
    stop();
    if (form.i.valueAsNumber < values.length - 1) set(form.i.valueAsNumber + 1);
  };
  form.i.oninput = (e) => {
    e.stopPropagation();
    stop();
    set(form.i.valueAsNumber);
  };
  form.onsubmit = (e) => e.preventDefault();
  form.value = values[0];
  form.o.value = format(values[0], 0, values);
  if (autoplay) requestAnimationFrame(start);
  return form;
}
