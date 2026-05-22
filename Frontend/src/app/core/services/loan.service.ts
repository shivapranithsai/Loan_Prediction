
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({
    providedIn: 'root'
})
export class LoanService {
    private http = inject(HttpClient);
    private apiUrl = 'http://localhost:5000/predict';

    predict(data: any): Observable<any> {
        return this.http.post<any>(this.apiUrl, data);
    }
}
