export interface WebManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose?: "any" | "maskable" | "monochrome";
}

export interface WebManifestShortcut {
  name: string;
  short_name: string;
  description: string;
  url: string;
  icons: readonly WebManifestIcon[];
}

export interface WebManifestLaunchHandler {
  client_mode: readonly string[] | string;
}

export interface WebAppManifest {
  id: string;
  name: string;
  short_name: string;
  description: string;
  lang: string;
  dir: "ltr" | "rtl" | "auto";
  orientation: string;
  start_url: string;
  scope: string;
  display: string;
  display_override: readonly string[];
  background_color: string;
  theme_color: string;
  categories: readonly string[];
  launch_handler: WebManifestLaunchHandler;
  icons: readonly WebManifestIcon[];
  shortcuts?: readonly WebManifestShortcut[];
}
