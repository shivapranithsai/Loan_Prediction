import { Routes } from '@angular/router';
import { LandingComponent } from './features/landing/landing';
import { UserEligibility } from './features/user/user-eligibility/user-eligibility';
import { UserResult } from './features/user/user-result/user-result';

export const routes: Routes = [
    { path: '', component: LandingComponent },
    { path: 'user/eligibility', component: UserEligibility },
    { path: 'user/result', component: UserResult },
    { path: '**', redirectTo: '' }
];
