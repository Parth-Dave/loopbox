<!-- The Studio's "What's this?" mode: the kit's explain bar, on the Studio's ui state, with
     "Learn this" for controls a lesson teaches. -->
<script lang="ts">
  import Explain from '../kit/Explain.svelte';
  import { ui } from '../state/ui.svelte';
  import { learnLink } from './learn-links';
</script>

<Explain on={ui.explain} onoff={() => ui.setExplain(false)} below={'[data-layout="phone"] [data-dock], [data-layout="phone"] [data-tabs]'} link={learnLink} />
