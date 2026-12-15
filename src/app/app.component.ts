import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { DialogHostComponent } from './shared/dialog/dialog-host.component';

@Component({
  selector: 'ef-root',
  standalone: true,
  imports: [RouterOutlet, DialogHostComponent],
  template: '<router-outlet /><ef-dialog-host />'
})
export class AppComponent {}
