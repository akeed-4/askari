/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  signal,
} from '@angular/core';
import { GoogleGenAI, Type } from '@google/genai';
import { environment } from './environment';

interface Dhikr {
  arabic_text: string;
  count: number;
  virtue: string;
}

interface AzkarCategory {
  name: string;
  items: Dhikr[];
}

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent implements OnInit {
  azkarData = signal<AzkarCategory[] | null>(null);
  selectedCategory = signal<AzkarCategory | null>(null);
  isLoading = signal<boolean>(true);
  error = signal<string | null>(null);
  currentlyPlaying = signal<Dhikr | null>(null);
  showAbout = signal<boolean>(false);
  arabicVoice = signal<SpeechSynthesisVoice | null>(null);
  shareStatus = signal<'idle' | 'copied'>('idle');
  showShareMenu = signal<boolean>(false);

  async ngOnInit(): Promise<void> {
    if ('serviceWorker' in navigator) {
      // Defer service worker registration until after the page has loaded
      // to avoid an "invalid state" error.
      window.addEventListener('load', () => {
        // In sandboxed environments, relative paths for Service Workers can be
        // resolved against the wrong origin. To prevent this, we construct an
        // absolute URL for the Service Worker script based on the current origin.
        const swUrl = `${window.location.origin}/sw.js`;
        navigator.serviceWorker
          .register(swUrl)
          .then((registration) => {
            console.log(
              'Service Worker registered with scope:',
              registration.scope,
            );
          })
          .catch((err) => {
            console.error('Service Worker registration failed:', err);
          });
      });
    }

    this.loadArabicVoice(); // Load voice for TTS

    if (!environment.apiKey) {
      this.error.set(
        'API key is not configured. Please set your Gemini API key in the environment file.',
      );
      this.isLoading.set(false);
      return;
    }

    try {
      const ai = new GoogleGenAI({apiKey: environment.apiKey});

      const schema = {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            name: {
              type: Type.STRING,
              description: "Category name in Arabic, e.g., 'أذكار الصباح'",
            },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  arabic_text: {
                    type: Type.STRING,
                    description: 'The remembrance text in Arabic.',
                  },
                  count: {
                    type: Type.INTEGER,
                    description: 'Number of times to repeat the remembrance.',
                  },
                  virtue: {
                    type: Type.STRING,
                    description:
                      'The virtue or benefit of this remembrance in Arabic.',
                  },
                },
                required: ['arabic_text', 'count', 'virtue'],
              },
            },
          },
          required: ['name', 'items'],
        },
      };

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents:
          'Please generate a very large and comprehensive list of Islamic remembrances (أذكار) for the following categories: "أذكار الصباح" (Morning Remembrances), "أذكار المساء" (Evening Remembrances), "أذكار بعد الصلاة" (Remembrances after Prayer), "أذكار النوم" (Remembrances before Sleeping), and "أدعية متنوعة" (Various Supplications). For each category, please provide a rich and diverse collection of at least 15-25 remembrances. The response must be in a JSON format that adheres to the provided schema. For each remembrance, provide the authentic Arabic text, the recommended repetition count, and its virtue or benefit in Arabic.',
        config: {
          responseMimeType: 'application/json',
          responseSchema: schema,
        },
      });

      const data = JSON.parse(response.text) as AzkarCategory[];
      this.azkarData.set(data);
    } catch (e) {
      console.error(e);
      this.error.set(
        'Failed to fetch remembrances from the Gemini API. Please check the console for more details.',
      );
    } finally {
      this.isLoading.set(false);
    }
  }

  selectCategory(category: AzkarCategory): void {
    this.stopPlayback();
    this.selectedCategory.set(category);
    this.showAbout.set(false);
  }

  showAboutSection(): void {
    this.stopPlayback();
    this.selectedCategory.set(null);
    this.showAbout.set(true);
  }

  goBack(): void {
    this.stopPlayback();
    this.selectedCategory.set(null);
    this.showAbout.set(false);
    this.error.set(null); // Clear any errors when navigating back
  }

  togglePlay(dhikr: Dhikr): void {
    const synth = window.speechSynthesis;
    if (!synth) {
      this.error.set('Your browser does not support text-to-speech.');
      return;
    }
    
    // Clear previous speech-related errors
    if(this.error()?.startsWith('Speech synthesis failed')) {
      this.error.set(null);
    }

    // If the clicked dhikr is currently playing, stop it.
    if (this.currentlyPlaying() === dhikr) {
      this.stopPlayback();
      return;
    }

    // Stop any other dhikr that might be playing.
    this.stopPlayback();

    const utterance = new SpeechSynthesisUtterance(dhikr.arabic_text);
    const voice = this.arabicVoice();
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = 'ar-SA'; // Fallback to language code
    }
    utterance.rate = 0.8; // Slightly slower for clarity
    utterance.pitch = 1.0;
    
    utterance.onend = () => {
      this.currentlyPlaying.set(null);
    };

    utterance.onerror = (event: SpeechSynthesisErrorEvent) => {
      console.error('SpeechSynthesisUtterance.onerror:', event.error);
      this.error.set(
        `Speech synthesis failed: ${event.error}. Your browser may not have an Arabic voice installed.`
      );
      this.currentlyPlaying.set(null);
    };

    this.currentlyPlaying.set(dhikr);
    synth.speak(utterance);
  }

  async shareApp(): Promise<void> {
    const shareData: {
      title: string;
      text: string;
      url?: string;
    } = {
      title: 'أذكاري اليومية',
      text: 'تطبيق إسلامي لقراءة ومتابعة الأذكار اليومية بسهولة.',
    };
    
    const shareableUrl = this.getShareableUrl();
    if (shareableUrl) {
      shareData.url = shareableUrl;
    } else {
      console.warn('Current URL is not valid for sharing, proceeding without it.');
    }

    // Use Web Share API if available
    if (navigator.share) {
      try {
        await navigator.share(shareData);
      } catch (err: any) {
        // Fallback to custom menu if sharing fails (but not if user cancels)
        if (err.name !== 'AbortError') {
          console.error('Web Share API failed:', err);
          this.showShareMenu.set(true);
        }
      }
    } else {
      // Fallback to custom menu if API is not available
      this.showShareMenu.set(true);
    }
  }
  
  closeShareMenu(): void {
    this.showShareMenu.set(false);
    this.shareStatus.set('idle');
  }

  async copyLink(): Promise<void> {
    const urlToCopy = this.getShareableUrl();
    if (!urlToCopy) {
      this.error.set('لا يوجد رابط صالح للنسخ.');
      setTimeout(() => this.error.set(null), 3000);
      return;
    }
    try {
      await navigator.clipboard.writeText(urlToCopy);
      this.shareStatus.set('copied');
      setTimeout(() => this.shareStatus.set('idle'), 2000);
    } catch (err) {
      console.error('Failed to copy URL:', err);
      this.error.set('لم نتمكن من نسخ الرابط.');
      setTimeout(() => this.error.set(null), 3000);
    }
  }

  get appUrl(): string {
    return this.getShareableUrl() ?? 'لا يتوفر رابط صالح للمشاركة.';
  }
  
  get twitterShareUrl(): string {
    const text = encodeURIComponent('تطبيق أذكاري اليومية - رفيقك اليومي لذكر الله');
    const shareableUrl = this.getShareableUrl();
    const urlParam = shareableUrl ? `&url=${encodeURIComponent(shareableUrl)}` : '';
    return `https://twitter.com/intent/tweet?text=${text}${urlParam}`;
  }

  get facebookShareUrl(): string {
    const shareableUrl = this.getShareableUrl();
    if (!shareableUrl) {
      return '#'; // Facebook sharer requires a URL, return a no-op link
    }
    const url = encodeURIComponent(shareableUrl);
    return `https://www.facebook.com/sharer/sharer.php?u=${url}`;
  }

  get whatsappShareUrl(): string {
    const title = 'تطبيق أذكاري اليومية - رفيقك اليومي لذكر الله';
    const shareableUrl = this.getShareableUrl();
    const urlPart = shareableUrl ? `\n${shareableUrl}` : '';
    const text = encodeURIComponent(`${title}${urlPart}`);
    return `https://api.whatsapp.com/send?text=${text}`;
  }


  private stopPlayback(): void {
    const synth = window.speechSynthesis;
    if (synth) {
      synth.cancel();
    }
    this.currentlyPlaying.set(null);
  }

  private loadArabicVoice(): void {
    if (!('speechSynthesis' in window)) {
      return;
    }
    
    const setVoice = () => {
      const voices = speechSynthesis.getVoices();
      const voice = voices.find(v => v.lang.startsWith('ar')) || null;
      this.arabicVoice.set(voice);
      if (!voice) {
          console.warn('No Arabic voice found for text-to-speech. The browser will use its default.');
      }
    };
    
    speechSynthesis.onvoiceschanged = setVoice;
    setVoice();
  }

  private getShareableUrl(): string | null {
    try {
      const url = new URL(window.location.href);
      if (url.protocol === 'http:' || url.protocol === 'https:') {
        return url.href;
      }
      return null;
    } catch (e) {
      // This can happen in sandboxed environments where location.href is not a valid URL.
      return null;
    }
  }
}