import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ImageVisualizerComponent } from './components/image-visualizer/image-visualizer.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ImageVisualizerComponent],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  protected readonly title = signal('angular-ocr');
}
