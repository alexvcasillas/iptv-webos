import { createSignal, For } from 'solid-js';
import { useApp } from '../context';
import { useKeys } from '../keys';
import { KEY } from '../../keys';
import { loadCredentials, type Credentials } from '../../config';
import { AuthError, createClient } from '../../xtream/client';

type Field = 'server' | 'username' | 'password';
const FIELDS: { key: Field; label: string; type: string }[] = [
  { key: 'server', label: 'Servidor', type: 'url' },
  { key: 'username', label: 'Usuario', type: 'text' },
  { key: 'password', label: 'Contraseña', type: 'password' },
];

export function Login() {
  const app = useApp();
  const pre = loadCredentials();
  const [values, setValues] = createSignal<Credentials>({ server: pre?.server ?? '', username: pre?.username ?? '', password: pre?.password ?? '' });
  const [idx, setIdx] = createSignal(0);
  const [error, setError] = createSignal('');
  const [busy, setBusy] = createSignal(false);
  const inputs: HTMLInputElement[] = [];

  async function submit() {
    if (busy()) return;
    setBusy(true);
    setError('');
    const c = values();
    try {
      await createClient(c).auth();
      app.login(c);
    } catch (e) {
      setError(e instanceof AuthError ? 'Usuario o contraseña incorrectos' : 'No se puede conectar con el servidor');
    } finally {
      setBusy(false);
    }
  }

  useKeys((e) => {
    const active = document.activeElement;
    const editing = !!active && active.tagName === 'INPUT';
    switch (e.keyCode) {
      case KEY.UP: if (editing) (active as HTMLElement).blur(); setIdx(Math.max(0, idx() - 1)); return true;
      case KEY.DOWN: if (editing) (active as HTMLElement).blur(); setIdx(Math.min(FIELDS.length, idx() + 1)); return true;
      case KEY.OK:
        if (idx() === FIELDS.length) { void submit(); return true; }
        if (editing) (active as HTMLElement).blur(); else inputs[idx()]?.focus();
        return true;
      case KEY.BACK:
        if (editing) { (active as HTMLElement).blur(); return true; }
        return false;
    }
    return false;
  });

  return (
    <div class="screen center" style={{ gap: '28px' }}>
      <div class="wordmark" style={{ 'font-size': '64px', 'margin-bottom': '24px' }}>IPTV</div>
      <For each={FIELDS}>
        {(f, i) => (
          <div class="field">
            <label for={`f-${f.key}`}>{f.label}</label>
            <input
              id={`f-${f.key}`}
              ref={(el) => (inputs[i()] = el)}
              type={f.type}
              classList={{ focused: idx() === i() }}
              value={values()[f.key]}
              onInput={(e) => setValues({ ...values(), [f.key]: e.currentTarget.value })}
            />
          </div>
        )}
      </For>
      <div class="error">{error()}</div>
      <button class="btn primary" classList={{ focused: idx() === FIELDS.length }}>{busy() ? 'Conectando…' : 'Entrar'}</button>
    </div>
  );
}
