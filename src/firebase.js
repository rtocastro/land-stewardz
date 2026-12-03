
import { initializeApp } from 'firebase/app'

import {
    getAuth,
    connectAuthEmulator
} from 'firebase/auth'

import {
    getFirestore,
    connectFirestoreEmulator
} from 'firebase/firestore'

export const isEmulatorMode =
    import.meta.env.DEV &&
    import.meta.env.MODE === 'emulator'

const firebaseConfig = isEmulatorMode
    ? {
        apiKey: 'demo-api-key',
        authDomain: 'demo-land-stewardz.firebaseapp.com',
        projectId: 'demo-land-stewardz',
        storageBucket: 'demo-land-stewardz.appspot.com',
        messagingSenderId: '123456789',
        appId: '1:123456789:web:demo'
    }
    : {
        apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
        authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
        storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
        messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
        appId: import.meta.env.VITE_FIREBASE_APP_ID
    }

const app = initializeApp(firebaseConfig)

export const auth = getAuth(app)
export const db = getFirestore(app)

if (isEmulatorMode) {
    connectAuthEmulator(
        auth,
        'http://127.0.0.1:9099'
    )

    connectFirestoreEmulator(
        db,
        '127.0.0.1',
        8080
    )

    console.info(
        '[LAND STEWARDZ] LOCAL EMULATOR MODE ACTIVE'
    )
}

export default app
