<!-- Kit icon: small line drawings that take the colour of the text around them. -->
<script lang="ts" module>
  const PATHS = {
    play: 'M5 3.5v9l7.5-4.5z',
    stop: 'M4.5 4.5h7v7h-7z',
    undo: 'M6 3 2.5 6.5 6 10M3 6.5h6.5a3.5 3.5 0 0 1 0 7H7',
    redo: 'M10 3l3.5 3.5L10 10M13 6.5H6.5a3.5 3.5 0 0 0 0 7H9',
    more: 'M3.5 8h.01M8 8h.01M12.5 8h.01',
    plus: 'M8 3v10M3 8h10',
    minus: 'M3 8h10',
    idea: 'M8 1.8l1.5 4.7 4.7 1.5-4.7 1.5L8 14.2 6.5 9.5 1.8 8l4.7-1.5z',
    sound: 'M2.5 6v4h2.5l3.5 3V3L5 6zM11 5.5a3.5 3.5 0 0 1 0 5',
    quiet: 'M2.5 6v4h2.5l3.5 3V3L5 6zM11 6l3 4M14 6l-3 4',
    left: 'M10 3 5 8l5 5',
    right: 'M6 3l5 5-5 5',
    up: 'M3 10l5-5 5 5',
    down: 'M3 6l5 5 5-5',
    trash: 'M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5',
    copy: 'M6 6h7v7H6zM3 10V3h7',
    loop: 'M3 8a5 5 0 0 1 8.5-3.5L13 6M13 2.5V6H9.5M13 8a5 5 0 0 1-8.5 3.5L3 10M3 13.5V10h3.5',
    edit: 'M3 13l.6-3L10.5 3 13 5.5 6 12.4z',
    close: 'M4 4l8 8M12 4l-8 8',
    check: 'M3 8.5l3.2 3.2L13 5',
    info: 'M8 7.5v4M8 4.6h.01',
    warn: 'M8 4v5M8 11.8h.01',
    blocks: 'M2.5 3.5h4.5v4H2.5zM9 3.5h4.5v4H9zM2.5 9.5h4.5v3H2.5zM9 9.5h4.5v3H9z',
    faders: 'M4 2.5v11M8 2.5v11M12 2.5v11M2.5 10h3M6.5 5h3M10.5 8h3',
    search: 'M7 2.8a4.2 4.2 0 1 1 0 8.4 4.2 4.2 0 0 1 0-8.4zM10.1 10.1l3.4 3.4',
    keys: 'M1.8 4.5h12.4v7H1.8zM4.3 7h.01M6.8 7h.01M9.3 7h.01M11.8 7h.01M5 9.4h6',
    moon: 'M12.8 9.6A5.3 5.3 0 0 1 6.4 3.2a5.3 5.3 0 1 0 6.4 6.4z',
    help: 'M5.9 6a2.1 2.1 0 1 1 2.7 2c-.4.2-.6.5-.6.9v.6M8 12h.01',
    song: 'M6 12V4.2l7-1.4v7.7M6 12a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 0 1 3.6 0zM13 10.5a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 0 1 3.6 0z',
    home: 'M2.5 7.5 8 2.8l5.5 4.7v6h-3.5v-4h-4v4H2.5z',
    arrow: 'M2.5 8h10.5M9 4l4 4-4 4',
    learn: 'M1.8 5.5 8 2.8l6.2 2.7L8 8.2zM4.5 6.8v3.3c1 .9 2.2 1.4 3.5 1.4s2.5-.5 3.5-1.4V6.8',
    feedback: 'M2.5 3h11v7.5H6l-3.5 3z',
    community: 'M6 7.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4zM1.8 13.2c0-2.4 1.9-4.1 4.2-4.1s4.2 1.7 4.2 4.1M10.6 7.1a1.9 1.9 0 0 0 0-3.8M11.8 9.4c1.5.5 2.4 1.9 2.4 3.8',
    mail: 'M2 3.8h12v8.4H2zM2.4 4.3 8 8.7l5.6-4.4',
    privacy: 'M8 2l5 2v3.5c0 3.3-2 5.4-5 6.5-3-1.1-5-3.2-5-6.5V4z',
    tempo: 'M6.2 2.8h3.6l2.6 10.4H3.6zM8 10.5l3.2-5.2',
    songs: 'M2.5 4h11M2.5 8h11M2.5 12h11',
    share: 'M6.4 8a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM13.6 3.8a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM13.6 12.2a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM6.2 7l3.6-2.2M6.2 9l3.6 2.2',
    download: 'M8 2.2v8M4.5 7l3.5 3.5L11.5 7M2.8 13.2h10.4',
    file: 'M4 2.2h5.3l2.7 2.7v8.9H4zM9.3 2.2v2.7H12',
    link: 'M6.7 9.3l2.6-2.6M5.5 7.3 4.1 8.7a2.3 2.3 0 0 0 3.2 3.2l1.4-1.4M10.5 8.7l1.4-1.4a2.3 2.3 0 0 0-3.2-3.2L7.3 5.5',
    code: 'M5.3 4.4 2.2 8l3.1 3.6M10.7 4.4 13.8 8l-3.1 3.6',
    paste: 'M3.1 3.1h9.8v10.7H3.1zM5.8 1.8h4.4v2.6H5.8z',
    tabs: 'M1.8 3.6h8.9v8H1.8zM5.3 3.6V2.5h8.9v8h-3.5',
    out: 'M8 10V2.5M5 5.2l3-3 3 3M3.5 8.5v5h9v-5',
    insert: 'M1.8 2.7v10.6M14.2 2.7v10.6M8 5v6M5 8h6',
  } as const;
  export type IconName = keyof typeof PATHS;
  const FILLED: IconName[] = ['play', 'stop', 'idea'];
</script>

<script lang="ts">
  let { name, size = 16 }: { name: IconName; size?: number } = $props();
  const filled = $derived(FILLED.includes(name));
</script>

<svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true" focusable="false">
  <path
    d={PATHS[name]}
    fill={filled ? 'currentColor' : 'none'}
    stroke="currentColor"
    stroke-width={filled ? 1 : name === 'more' ? 2.6 : 1.9}
    stroke-linecap="round"
    stroke-linejoin="round"
  />
</svg>

<style>
  svg { display: block; flex: none; }
</style>
