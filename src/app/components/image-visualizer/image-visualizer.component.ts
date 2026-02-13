
import { Component, signal, inject, computed } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ImageCropperComponent, ImageCroppedEvent, LoadedImage } from 'ngx-image-cropper';
import { OcrService } from '../../services/ocr.service';
import { DomSanitizer } from '@angular/platform-browser';
import UTIF from 'utif';

@Component({
  selector: 'app-image-visualizer',
  standalone: true,
  imports: [CommonModule, ImageCropperComponent, FormsModule, ReactiveFormsModule],
  template: `
    <div class="visualizer-container">
      <div class="controls" [formGroup]="settingsForm">
        <input type="file" (change)="fileChangeEvent($event)" accept="image/png, image/tiff, image/jpeg" />
        
        <div class="settings-group">
            <select formControlName="language">
            <option value="eng">English</option>
            <option value="spa">Spanish</option>
            <option value="fra">French</option>
            <option value="deu">German</option>
            <option value="por">Portuguese</option>
            </select>

            <select formControlName="psm" title="Page Segmentation Mode">
            <option value="3">Auto</option>
            <option value="6">Single Block</option>
            <option value="7">Single Line</option>
            <option value="8">Single Word</option>
            <option value="10">Single Char</option>
            </select>

            <input type="text" formControlName="whitelist" placeholder="Allowed chars (e.g. 0-9)" title="Character Whitelist" />
        </div>

        <button (click)="extractText()" [disabled]="!croppedImage() || isProcessing()">
          {{ isProcessing() ? 'Extracting...' : 'Extract Text from Selection' }}
        </button>
      </div>

      <div class="content-area">
        <div class="cropper-wrapper">
          <image-cropper
            [imageChangedEvent]="imageChangedEvent()"
            [imageBase64]="imageBase64()"
            [maintainAspectRatio]="false"
            format="png"
            (imageCropped)="imageCropped($event)"
            (imageLoaded)="imageLoaded()"
            (cropperReady)="cropperReady()"
            (loadImageFailed)="loadImageFailed()"
          ></image-cropper>
        </div>

        <div class="results-panel" *ngIf="ocrResult()">
          <h3>Extracted Text:</h3>
          <pre>{{ ocrResult() }}</pre>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .visualizer-container {
      display: flex;
      flex-direction: column;
      gap: 20px;
      padding: 20px;
    }
    .controls {
      display: flex;
      gap: 10px;
      align-items: center;
      flex-wrap: wrap;
    }
    .settings-group {
        display: flex;
        gap: 5px;
    }
    input[type="text"] {
        padding: 5px;
        border: 1px solid #ccc;
        border-radius: 4px;
        width: 150px;
    }
    select {
        padding: 5px;
        border-radius: 4px;
        border: 1px solid #ccc;
    }
    .content-area {
      display: flex;
      gap: 20px;
      flex-wrap: wrap;
    }
    .cropper-wrapper {
      flex: 1;
      min-width: 300px;
      border: 1px solid #ccc;
    }
    .results-panel {
      flex: 1;
      min-width: 300px;
      background: #f5f5f5;
      padding: 15px;
      border-radius: 4px;
    }
    pre {
      white-space: pre-wrap;
      word-wrap: break-word;
    }
  `]
})
export class ImageVisualizerComponent {
  private ocrService = inject(OcrService);
  private sanitizer = inject(DomSanitizer);

  imageChangedEvent = signal<Event | null>(null);
  imageBase64 = signal<string | undefined>(undefined);
  croppedImage = signal<Blob | null>(null);
  ocrResult = signal<string>('');
  isProcessing = signal<boolean>(false);
  settingsForm = new FormGroup({
    language: new FormControl('eng', { nonNullable: true }),
    whitelist: new FormControl<string>(''),
    psm: new FormControl<string>('3') // 3 is Auto
  });

  fileChangeEvent(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) return;

    const file = input.files[0];
    const fileType = file.type.toLowerCase();

    // Clear previous state
    this.ocrResult.set('');
    this.imageChangedEvent.set(null);
    this.imageBase64.set(undefined);

    // Check if TIFF
    if (fileType === 'image/tiff' || file.name.toLowerCase().endsWith('.tif') || file.name.toLowerCase().endsWith('.tiff')) {
      this.handleTiff(file);
    } else {
      // Standard image (PNG/JPG)
      this.imageChangedEvent.set(event);
    }
  }

  private handleTiff(file: File) {
    const reader = new FileReader();
    reader.onload = (e: any) => {
      try {
        const buffer = e.target.result;
        const ifds = UTIF.decode(buffer);

        if (!ifds || ifds.length === 0) {
          console.error('No IFDs found in TIFF');
          return;
        }

        UTIF.decodeImage(buffer, ifds[0]);
        const rgba = UTIF.toRGBA8(ifds[0]);
        const width = ifds[0].width;
        const height = ifds[0].height;

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const imgData = ctx.createImageData(width, height);
        for (let i = 0; i < rgba.length; i++) {
          imgData.data[i] = rgba[i];
        }
        ctx.putImageData(imgData, 0, 0);

        // Set as base64 png for the cropper
        this.imageBase64.set(canvas.toDataURL('image/png'));
      } catch (err) {
        console.error('Error parsing TIFF:', err);
        this.ocrResult.set('Error parsing TIFF file.');
      }
    };
    reader.readAsArrayBuffer(file);
  }

  imageCropped(event: ImageCroppedEvent) {
    if (event.blob) {
      this.croppedImage.set(event.blob);
    }
  }

  imageLoaded() {
    // show cropper
  }

  cropperReady() {
    // cropper ready
  }

  loadImageFailed() {
    console.error('Image load failed');
  }

  async extractText() {
    const blob = this.croppedImage();
    if (!blob) return;

    this.isProcessing.set(true);
    try {
      // Convert blob to base64 or object URL for tesseract
      const objectUrl = URL.createObjectURL(blob);
      const { language, whitelist, psm } = this.settingsForm.getRawValue();
      const options = {
        tessedit_char_whitelist: whitelist || undefined,
        tessedit_pageseg_mode: psm || undefined
      };

      const text = await this.ocrService.recognize(objectUrl, language, options);
      this.ocrResult.set(text);
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      console.error('OCR Error:', err);
      this.ocrResult.set('Error extracting text.');
    } finally {
      this.isProcessing.set(false);
    }
  }
}
