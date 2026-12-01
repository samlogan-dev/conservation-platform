import axios from 'axios'

/**
 * The API base. In production the Worker serves the site and the API from one origin, so the
 * default is the relative `/api`; locally `.env.development` points it at the Node API.
 * Exported for plain links (CSV downloads) that bypass axios.
 */
export const API_BASE_URL: string = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '')

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

export default apiClient
