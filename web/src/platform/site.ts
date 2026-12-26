/* What differs between the live site and staging. Learn is open on staging and in tests; on
   loopbox.party it shows "coming soon" until it is ready (TASK-011). */

export const learnOpen: boolean = __LEARN_OPEN__;

/** The Loopbox community on Discord: linked from the home page footer and the Studio's More menu. */
export const discordUrl = 'https://discord.gg/7paftUAjNN';

/** Where people can write to us: linked as "Contact us" next to the Discord link. Cloudflare Email
    Routing forwards it to the owner's inbox. */
export const contactEmail = 'hello@loopbox.party';

/** Public source repository (DEC-026; public since 2026-12-14 under AGPL-3.0-only). */
export const sourceUrl: string | null = 'https://github.com/Parth-Dave/loopbox';

/** Subject line for a source-code request while `sourceUrl` is not set. */
export const sourceRequestMailto = `mailto:${contactEmail}?subject=${encodeURIComponent('Loopbox source code')}`;

/** This build's number (minutes since 2020), saved with My songs so an older open tab knows to reload. */
export const appBuild: number = __APP_BUILD__;
