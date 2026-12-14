declare module 'butterchurn' {
  export interface ButterchurnVisualizer {
    connectAudio(audioNode: AudioNode): void;
    loadPreset(preset: Record<string, unknown>, blendTimeSeconds?: number): void;
    loadExtraImages(imageData: Record<string, unknown>): void;
    setRendererSize(width: number, height: number, opts?: Record<string, unknown>): void;
    setInternalMeshSize(width: number, height: number): void;
    setOutputAA(useAA: boolean): void;
    render(opts?: Record<string, unknown>): void;
    launchSongTitleAnim(text: string): void;
    toDataURL(): string;
  }

  export interface ButterchurnModule {
    createVisualizer(
      context: AudioContext,
      canvas: HTMLCanvasElement,
      opts: {
        width: number;
        height: number;
        pixelRatio?: number;
        textureRatio?: number;
        meshWidth?: number;
        meshHeight?: number;
      }
    ): ButterchurnVisualizer;
  }

  const butterchurn: ButterchurnModule;
  export default butterchurn;
}

declare module 'butterchurn/lib/butterchurnExtraImages.min.js' {
  const extraImages: {
    getImages(): Record<string, unknown>;
  };
  export default extraImages;
}

declare module 'butterchurn-presets' {
  const presets: {
    getPresets(): Record<string, Record<string, unknown>>;
  };
  export default presets;
}

declare module 'butterchurn-presets/lib/butterchurnPresetsExtra.min.js' {
  const presets: {
    getPresets(): Record<string, Record<string, unknown>>;
  };
  export default presets;
}

declare module 'butterchurn-presets/lib/butterchurnPresetsExtra2.min.js' {
  const presets: {
    getPresets(): Record<string, Record<string, unknown>>;
  };
  export default presets;
}

declare module 'butterchurn-presets/lib/butterchurnPresetsMD1.min.js' {
  const presets: {
    getPresets(): Record<string, Record<string, unknown>>;
  };
  export default presets;
}

declare module 'milkdrop-preset-converter' {
  export function convertPreset(
    presetText: string,
    presetName?: string
  ): Promise<Record<string, unknown>>;
}
