<!--
  Send feedback (docs/redesign/17-feedback.md; feedback-board.html). A problem or an idea, sent to
  Loopbox's own database; ideas also show the wishlist the lead picked, with votes. Opened from the
  home page's footer and from More. The words stay here until they are sent.
-->
<script module lang="ts">
  import type { FeedbackKind } from '../../core/feedback';

  /** The unsent message, kept while the panel is closed and opened again. */
  const draft: { kind: FeedbackKind; words: string; song: boolean } = { kind: 'problem', words: '', song: false };
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { MIN_MS, SONG_MAX, WORDS_MAX, canSend, cleanWords, type Wish } from '../../core/feedback';
  import { STUDIO_REASONS } from '../../core/metrics/studio';
  import { writeShare } from '../../core/song/share';
  import { songStore } from '../../state/song.svelte';
  import { loadWishes, messageId, myVotes, sendFeedback, vote, type SendResult } from '../../platform/feedback';
  import { canSendStudioReason, countEvent } from '../../platform/metrics';

  interface Props {
    /** Where it was opened: the Studio can add the open song. */
    page?: 'home' | 'studio';
  }
  let { page = 'home' }: Props = $props();

  const KINDS: { value: FeedbackKind; label: string }[] = [
    { value: 'problem', label: "Something's wrong" },
    { value: 'idea', label: 'An idea' },
  ];
  const WARN: Record<Exclude<SendResult, 'sent'>, string> = {
    limit: 'A lot was sent from here just now. Your words are kept: try again in a minute.',
    full: 'Feedback is full for today. Your words are kept: try again tomorrow.',
    offline: 'Not sent: no connection. Your words are kept.',
    failed: 'Not sent: something went wrong. Your words are kept: try again.',
  };

  let kind = $state<FeedbackKind>(draft.kind);
  let words = $state(draft.words);
  let withSong = $state(draft.song);
  let hp = $state('');
  let sending = $state(false);
  let sent = $state(false);
  let warn = $state<Exclude<SendResult, 'sent'> | null>(null);
  let wishes = $state<Wish[]>([]);
  let voted = $state(new Set<number>());
  let showStudioReason = $state(false);
  let studioReasonSent = $state(false);
  let opened = 0;

  const length = $derived(cleanWords(words).length);
  const ready = $derived(canSend(words) && !sending);

  $effect(() => {
    draft.kind = kind;
    draft.words = words;
    draft.song = withSong;
  });

  onMount(() => {
    opened = performance.now();
    voted = myVotes();
    showStudioReason = page === 'studio' && canSendStudioReason();
    void loadWishes().then((list) => {
      if (list) wishes = list;
    });
  });

  async function send() {
    if (!ready) return;
    sending = true;
    warn = null;
    const wait = MIN_MS - (performance.now() - opened);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    let song: string | undefined;
    if (kind === 'problem' && withSong && page === 'studio') {
      const s = writeShare(songStore.song);
      if (s.length <= SONG_MAX) song = s;
    }
    const result = await sendFeedback({ i: messageId(), k: kind, w: words, p: page, s: song, ms: Math.round(performance.now() - opened), hp });
    sending = false;
    if (result === 'sent') {
      sent = true;
      words = '';
      withSong = false;
    } else warn = result;
  }

  function again() {
    sent = false;
    opened = performance.now();
  }

  function answerStudioReason(reason: string): void {
    studioReasonSent = countEvent('studio-reason', { p: 'studio', m: reason });
    showStudioReason = canSendStudioReason();
  }

  async function toggle(w: Wish) {
    const on = !voted.has(w.id);
    if (!(await vote(w.id, on))) return;
    voted = myVotes();
    wishes = wishes.map((x) => (x.id === w.id ? { ...x, votes: Math.max(0, x.votes + (on ? 1 : -1)) } : x));
  }
</script>

<div class="fb" data-feedback-panel>
  {#if sent}
    <div class="done" data-feedback-sent>
      <span class="tick" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
      <b>Thanks, it's sent</b>
      <p>It goes straight to the people making Loopbox.</p>
      <button type="button" class="ghost" data-help="Opens an empty message to send something else." data-help-title="Send another" onclick={again}>Send another</button>
    </div>
  {:else}
    {#if studioReasonSent}
      <p class="note" role="status">Thanks, that helps.</p>
    {:else if showStudioReason}
      <details class="studio-reason">
        <summary>What got in the way?</summary>
        {#each Object.entries(STUDIO_REASONS) as [reason, label] (reason)}
          <button type="button" onclick={() => answerStudioReason(reason)}>{label}</button>
        {/each}
      </details>
    {/if}

    <div class="seg" role="radiogroup" aria-label="Kind" data-feedback-kind data-help="Pick what you're sending: a problem, or an idea for Loopbox." data-help-title="Kind">
      {#each KINDS as k (k.value)}
        <button type="button" role="radio" aria-checked={kind === k.value} class:on={kind === k.value} onclick={() => { kind = k.value; warn = null; }}>{k.label}</button>
      {/each}
    </div>

    <label class="field">
      <span>{kind === 'problem' ? 'What happened?' : 'What would you like Loopbox to do?'}</span>
      <textarea
        bind:value={words}
        maxlength={WORDS_MAX}
        rows="5"
        placeholder={kind === 'problem' ? 'For example: I pressed Play and heard nothing.' : 'For example: a piano sound, or saving a song for another music app.'}
        data-feedback-words
        data-help="Your words, up to 1000 characters. Nothing that names you is sent with them."
        data-help-title="Your words"
      ></textarea>
      <small aria-live="polite">{length} / {WORDS_MAX}</small>
    </label>
    <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" bind:value={hp} />

    {#if kind === 'problem' && page === 'studio'}
      <label class="check" data-help="Sends the open song with your words, so it can be heard as you hear it." data-help-title="Add the open song">
        <input type="checkbox" bind:checked={withSong} data-feedback-song />
        <span>Add the open song<small>So it can be heard as you hear it. Off unless you tick it.</small></span>
      </label>
    {/if}

    {#if warn}
      <p class="warn" role="alert" data-feedback-warn={warn}><b aria-hidden="true">!</b><span>{WARN[warn]}</span></p>
    {/if}

    <button type="button" class="send" disabled={!ready} data-feedback-send data-help="Sends your message to the people making Loopbox." data-help-title="Send" onclick={send}>{sending ? 'Sending…' : 'Send'}</button>

    {#if kind === 'idea' && wishes.length}
      <div class="wish" data-wishlist>
        <h3>Asked for most</h3>
        <p>Ideas being looked at. Press one you'd like too.</p>
        {#each wishes as w (w.id)}
          <div class="row">
            <span>{w.title}</span>
            <button
              type="button"
              class="vote"
              class:on={voted.has(w.id)}
              aria-pressed={voted.has(w.id)}
              aria-label={`${w.title}: ${w.votes} votes`}
              data-wish={w.id}
              data-help="Adds your vote to this idea. Press again to take it back."
              data-help-title="Vote"
              onclick={() => toggle(w)}
            >▲ {w.votes}</button>
          </div>
        {/each}
      </div>
    {:else}
      <p class="note">Sent with the page you're on and the kind of device. No name, no address, no reply needed.</p>
    {/if}
  {/if}
</div>

<style>
  .fb { display: flex; flex-direction: column; gap: 14px; max-width: 400px; padding-bottom: var(--s-2); }
  .studio-reason { border-bottom: 1.5px solid var(--edge); padding-bottom: 8px; }
  .studio-reason summary { cursor: pointer; min-height: 32px; font-size: 14px; font-weight: 700; }
  .studio-reason button { display: block; width: 100%; min-height: 36px; margin: 4px 0; padding: 6px 10px; text-align: left; border: 1.5px solid var(--edge); border-radius: var(--r-block); background: var(--card); color: var(--ink); font: 600 13px var(--font-ui); }
  .seg { display: flex; border: 1.5px solid var(--ink); border-radius: var(--r-block); overflow: hidden; }
  .seg button { flex: 1; min-height: 40px; border: 0; background: transparent; color: var(--ink); font: 700 13.5px var(--font-ui); touch-action: manipulation; transition: background var(--t-press) var(--ease-settle); }
  .seg button + button { border-left: 1.5px solid var(--ink); }
  .seg button.on { background: var(--ink); color: var(--paper); }
  .field { display: flex; flex-direction: column; gap: 6px; }
  .field > span { font-weight: 700; font-size: 14px; }
  textarea { min-height: 120px; resize: none; border: 1.5px solid var(--edge); border-radius: var(--r-block); background: var(--paper); color: var(--ink); font: 15px/1.4 var(--font-ui); padding: 10px 12px; }
  textarea:focus { outline: none; border-color: var(--ink); }
  textarea::placeholder { color: var(--mute); }
  .field small { align-self: flex-end; font: 12px var(--font-mono); color: var(--mute); }
  .hp { position: absolute; left: -9999px; width: 1px; height: 1px; opacity: 0; }
  .check { display: flex; gap: 10px; align-items: flex-start; font-size: 14px; line-height: 1.35; cursor: pointer; }
  .check input { appearance: none; flex: none; width: 20px; height: 20px; margin: 0; border: 1.5px solid var(--ink); border-radius: 5px; display: grid; place-items: center; background: transparent; }
  .check input:checked { background: var(--ink); }
  .check input:checked::after { content: '✓'; color: var(--paper); font-size: 13px; font-weight: 800; }
  .check input:focus-visible { outline: 2px solid var(--hot); outline-offset: 2px; }
  .check small { display: block; color: var(--mute); font-size: 12.5px; }
  .send { min-height: 48px; border: 1.5px solid var(--ink); border-radius: var(--r-block); background: var(--ink); color: var(--paper); font: 700 16px var(--font-ui); box-shadow: 0 var(--ledge) 0 var(--hot); }
  .send:not(:disabled):active { transform: translateY(var(--ledge)); box-shadow: none; }
  .send:disabled { opacity: 0.45; box-shadow: none; }
  .note { margin: 0; color: var(--mute); font-size: 12.5px; line-height: 1.4; }
  .warn { margin: 0; display: flex; gap: 8px; align-items: flex-start; font-size: 14px; line-height: 1.4; font-weight: 600; color: var(--ink); background: color-mix(in srgb, var(--hot) 22%, transparent); border-radius: var(--r-block); padding: 10px 12px; }
  .warn b { flex: none; width: 20px; height: 20px; border-radius: 50%; background: var(--hot); color: #fff; display: grid; place-items: center; font-size: 13px; }
  .done { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 10px; padding: 26px 6px 10px; }
  .tick { width: 56px; height: 56px; border-radius: 50%; background: var(--t-sage); display: grid; place-items: center; color: #fff; box-shadow: 0 var(--ledge) 0 var(--ink); }
  .done b { font-size: 20px; }
  .done p { margin: 0; color: var(--mute); font-size: 14px; line-height: 1.45; max-width: 300px; }
  .ghost { min-height: 44px; padding: 0 18px; border: 1.5px solid var(--ink); border-radius: var(--r-block); background: var(--card); color: var(--ink); font: 700 15px var(--font-ui); margin-top: 6px; }
  .wish { border-top: 1.5px solid var(--edge); padding-top: 12px; display: flex; flex-direction: column; gap: 8px; }
  .wish h3 { margin: 0; font-size: 14px; }
  .wish p { margin: 0; color: var(--mute); font-size: 12.5px; }
  .row { display: flex; align-items: center; gap: 10px; min-height: 44px; }
  .row span { flex: 1; font-size: 14.5px; font-weight: 600; }
  .vote { min-width: 64px; min-height: 36px; border: 1.5px solid var(--ink); border-radius: 999px; background: transparent; color: var(--ink); font: 700 13px var(--font-mono); touch-action: manipulation; }
  .vote.on { background: var(--ink); color: var(--paper); }
</style>
