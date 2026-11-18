import { createSignal, Show } from 'solid-js';

/** Image with a text placeholder when the image is missing or fails to load. */
export function Art(props: { src: string | null; title: string; class?: string }) {
  const [failed, setFailed] = createSignal(false);
  return (
    <Show when={props.src && !failed()} fallback={<div class={props.class ?? 'ph'}>{props.title}</div>}>
      <img src={props.src!} alt="" decoding="async" onError={() => setFailed(true)} />
    </Show>
  );
}
