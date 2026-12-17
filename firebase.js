
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";

import { getAuth } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

import { getFirestore } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

// Replace these placeholder values with your Firebase web app configuration.
const firebaseConfig = {
    apiKey: "AIzaSyCyvQWJ_xoJ5r8gzKZB7kbjs9VN4TlvX1o",
  authDomain: "real-time-chat-app-4bde7.firebaseapp.com",
  projectId: "real-time-chat-app-4bde7",
  storageBucket: "real-time-chat-app-4bde7.firebasestorage.app",
  messagingSenderId: "822843267709",
  appId: "1:822843267709:web:f07c213101a9a484aaef14",
  measurementId: "G-JX9YFK7EM6"

};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
