
import { Injectable } from '@angular/core';
import { createWorker, PSM } from 'tesseract.js';

@Injectable({
    providedIn: 'root'
})
export class OcrService {

    async recognize(image: string, language: string = 'eng', options: { tessedit_char_whitelist?: string, tessedit_pageseg_mode?: string | PSM } = {}): Promise<string> {
        const worker = await createWorker(language);
        await worker.setParameters(options as any);
        const ret = await worker.recognize(image);
        await worker.terminate();
        return ret.data.text;
    }
}
