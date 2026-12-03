import axios from "axios";

/** API base URL: set VITE_API_URL in .env (see .env.example). */
export const API_URL: string = import.meta.env.VITE_API_URL || 'http://localhost:3500';

const httpRequest = axios.create({ baseURL: API_URL });

export {
    httpRequest
}
