
import { auth, db } from "./firebase.js";

import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

import {
    collection,
    addDoc,
    query,
    orderBy,
    limit,
    onSnapshot,
    serverTimestamp,
    Timestamp,
    deleteDoc,
    doc,
    setDoc,
    getDocs,
    where
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

// HTML elements
const authSection = document.getElementById("authSection");
const chatSection = document.getElementById("chatSection");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const authMessage = document.getElementById("authMessage");
const chatMessage = document.getElementById("chatMessage");
const messagesDiv = document.getElementById("messages");
const messageInput = document.getElementById("messageInput");
const typingIndicator = document.getElementById("typingIndicator");
const usersList = document.getElementById("usersList");

let unsubscribeMessages = null;
let unsubscribeUsers = null;
let unsubscribeTyping = null;
let typingTimer = null;
let expiryCheckInterval = null;
// REGISTER
document.getElementById("registerBtn").addEventListener("click", async () => {
    try {
        const email = emailInput.value.trim();
        const password = passwordInput.value;

        if (!email || !password) {
            authMessage.textContent = "Enter email and password.";
            return;
        }

        await createUserWithEmailAndPassword(auth, email, password);
        authMessage.textContent = "Account created successfully!";
    } catch (error) {
        authMessage.textContent = error.message;
    }
});

// LOGIN
document.getElementById("loginBtn").addEventListener("click", async () => {
    try {
        const email = emailInput.value.trim();
        const password = passwordInput.value;

        if (!email || !password) {
            authMessage.textContent = "Enter email and password.";
            return;
        }

        await signInWithEmailAndPassword(auth, email, password);
        authMessage.textContent = "Login successful!";
    } catch (error) {
        authMessage.textContent = error.message;
    }
});

// ONLINE / OFFLINE STATUS
async function updateUserStatus(user, status) {
    await setDoc(doc(db, "users", user.uid), {
        uid: user.uid,
        email: user.email,
        status,
        lastSeen: serverTimestamp()
    }, { merge: true });
}

// REMOVE EXPIRED MESSAGES
async function deleteExpiredMessages() {
    try {
        const expiredQuery = query(
            collection(db, "messages"),
            where("expiresAt", "<=", Timestamp.now()),
            limit(100)
        );

        const snapshot = await getDocs(expiredQuery);

        await Promise.all(
            snapshot.docs.map(messageDoc => deleteDoc(messageDoc.ref))
        );

        console.log("Expired messages removed:", snapshot.size);
    } catch (error) {
        console.error("Expiry cleanup error:", error);
    }
}


// DISPLAY REAL-TIME MESSAGES
function loadMessages() {
    const messagesQuery = query(
        collection(db, "messages"),
        orderBy("createdAt", "asc"),
        limit(100)
    );

    unsubscribeMessages = onSnapshot(
        messagesQuery,

        (snapshot) => {
            messagesDiv.innerHTML = "";

            snapshot.forEach((messageDoc) => {
                const data = messageDoc.data();

                // Get message expiry time
                const expiresAtMs = data.expiresAt?.toMillis?.();

                // Skip expired messages
                if (expiresAtMs && expiresAtMs <= Date.now()) {
                    return;
                }

                const own = data.senderId === auth.currentUser?.uid;

                const messageBox = document.createElement("div");
                messageBox.className = own
                    ? "message-item own"
                    : "message-item";

                if (expiresAtMs) {
                    messageBox.dataset.expiresAt = String(expiresAtMs);
                }

                const sender = document.createElement("div");
                sender.className = "sender";
                sender.textContent = own
                    ? "You"
                    : data.senderEmail || "ChatWave User";

                const messageText = document.createElement("div");
                messageText.className = "message-text";
                messageText.textContent = data.text || "";

                const time = document.createElement("small");
                time.className = "message-time";

                if (data.createdAt) {
                    time.textContent = data.createdAt.toDate()
                        .toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit"
                        });
                } else {
                    time.textContent = "Sending...";
                }

                messageBox.append(sender, messageText, time);

                // Delete button for own messages
                if (own) {
                    const deleteButton = document.createElement("button");
                    deleteButton.textContent = "Delete";
                    deleteButton.className = "delete-btn";

                    deleteButton.addEventListener("click", async () => {
                        try {
                            await deleteDoc(
                                doc(db, "messages", messageDoc.id)
                            );
                        } catch (error) {
                            chatMessage.textContent = error.message;
                        }
                    });

                    messageBox.appendChild(deleteButton);
                }

                messagesDiv.appendChild(messageBox);

                // Automatically remove message after its expiry time
                if (expiresAtMs) {
                    const remainingTime = Math.max(
                        0,
                        expiresAtMs - Date.now()
                    );

                    setTimeout(() => {
                        messageBox.remove();
                    }, remainingTime);
                }
            });

            messagesDiv.scrollTop = messagesDiv.scrollHeight;
        },

        // Error handler must be the third onSnapshot argument
        (error) => {
            chatMessage.textContent =
                "Message loading failed: " + error.message;

            console.error("Message listener error:", error);
        }
    );
}

// SEND MESSAGE
document.getElementById("messageForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const user = auth.currentUser;
    const text = messageInput.value.trim();

    if (!user || !text) return;

    try {
        await addDoc(collection(db, "messages"), {
            senderId: user.uid,
            senderEmail: user.email,
            text,
            createdAt: serverTimestamp(),
            expiresAt: Timestamp.fromDate(
    new Date(Date.now() + 5 * 60 * 1000)
)
        });

        messageInput.value = "";

        clearTimeout(typingTimer);
        await deleteDoc(doc(db, "typing", user.uid)).catch(() => {});

        chatMessage.textContent = "";
    } catch (error) {
        chatMessage.textContent = "Message sending failed: " + error.message;
        console.error(error);
    }
});

// DISPLAY USERS
function loadUsers() {
    unsubscribeUsers = onSnapshot(
        collection(db, "users"),
        (snapshot) => {
            usersList.innerHTML = "";

            snapshot.forEach((userDoc) => {
                const data = userDoc.data();

                const item = document.createElement("div");
                item.className = "user-item";

                const dot = document.createElement("span");
                dot.className = data.status === "online"
                    ? "online-dot"
                    : "offline-dot";

                const name = document.createElement("span");
                name.textContent = data.email || "ChatWave User";

                const status = document.createElement("small");
                status.textContent = data.status || "offline";

                item.append(dot, name, status);
                usersList.appendChild(item);
            });
        },
        (error) => {
            chatMessage.textContent = error.message;
        }
    );
}

// UPDATE TYPING STATUS
messageInput.addEventListener("input", async () => {
    const user = auth.currentUser;
    if (!user) return;

    clearTimeout(typingTimer);

    const typingRef = doc(db, "typing", user.uid);

    try {
        if (!messageInput.value.trim()) {
            await deleteDoc(typingRef).catch(() => {});
            return;
        }

        await setDoc(typingRef, {
            email: user.email,
            isTyping: true,
            updatedAt: serverTimestamp()
        });

        typingTimer = setTimeout(async () => {
            await deleteDoc(typingRef).catch(() => {});
        }, 2000);
    } catch (error) {
        console.error("Typing update failed:", error);
    }
});

// LISTEN FOR OTHER USERS TYPING
function loadTypingStatus() {
    unsubscribeTyping = onSnapshot(
        collection(db, "typing"),
        (snapshot) => {
            const typingUsers = [];

            snapshot.forEach((typingDoc) => {
                const data = typingDoc.data();

                if (
                    typingDoc.id !== auth.currentUser?.uid &&
                    data.isTyping === true
                ) {
                    typingUsers.push(data.email || "Another user");
                }
            });

            typingIndicator.textContent = typingUsers.length
                ? typingUsers.join(", ") + " is typing..."
                : "";
        },
        (error) => console.error("Typing listener error:", error)
    );
}

// LOGOUT
document.getElementById("logoutBtn").addEventListener("click", async () => {
    const user = auth.currentUser;

    try {
        if (user) {
            clearTimeout(typingTimer);
            await deleteDoc(doc(db, "typing", user.uid)).catch(() => {});
            await updateUserStatus(user, "offline");
        }

        await signOut(auth);
    } catch (error) {
        chatMessage.textContent = error.message;
    }
});

// AUTHENTICATION STATE
onAuthStateChanged(auth, async (user) => {
    if (unsubscribeMessages) unsubscribeMessages();
    if (unsubscribeUsers) unsubscribeUsers();
    if (unsubscribeTyping) unsubscribeTyping();

    unsubscribeMessages = null;
    unsubscribeUsers = null;
    unsubscribeTyping = null;

    messagesDiv.innerHTML = "";
    usersList.innerHTML = "";
    typingIndicator.textContent = "";
    chatMessage.textContent = "";

    if (!user) {
        authSection.hidden = false;
        chatSection.hidden = true;
        return;
    }

    authSection.hidden = true;
    chatSection.hidden = false;

    document.getElementById("currentUser").textContent =
        "Logged in as: " + user.email;

    try {
        await updateUserStatus(user, "online");

        document.getElementById("statusDot").style.background = "#22c55e";
        document.getElementById("statusText").textContent = "Online";

        await deleteExpiredMessages();

        loadMessages();
        loadUsers();
        loadTypingStatus();
    } catch (error) {
        chatMessage.textContent = error.message;
        console.error("Login setup error:", error);
    }
});
