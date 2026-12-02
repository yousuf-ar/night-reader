declare module 'react-native-tts' {
  interface TtsOptions {
    id?: string;
    iosVoiceId?: string;
    rate?: number;
    androidParams?: Record<string, unknown>;
  }
  export default class Tts {
    static getInitStatus(): Promise<string>;
    static requestInstallEngine(): Promise<boolean>;
    static setDefaultLanguage(language: string): Promise<string>;
    static setDefaultRate(rate: number, skipTransform?: boolean): Promise<boolean>;
    static setDefaultPitch(pitch: number): Promise<boolean>;
    static setDefaultVoice(voiceId: string): Promise<boolean>;
    static voices(): Promise<Array<Record<string, unknown>>>;
    static speak(utterance: string, options?: TtsOptions): Promise<string>;
    static stop(onWordBoundary?: boolean): Promise<boolean>;
    static pause(onWordBoundary?: boolean): Promise<boolean>;
    static resume(): Promise<boolean> | void;
    static addEventListener(event: string, handler: (payload: any) => void): any;
    static removeEventListener(event: string, handler: (payload: any) => void): void;
  }
}
