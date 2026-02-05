import dotenv from "dotenv";
import express, { json } from "express";
import ImageKit from "@imagekit/nodejs";
import cors from "cors";
import mongoose from "mongoose";
import { Chat } from "./models/chat.model.js";
import { UserChats } from "./models/userChats.model.js";
import { clerkMiddleware, getAuth, requireAuth } from "@clerk/express";

dotenv.config({
  path: "./.env",
});

const app = express();
const port = 3000;

app.use(json({ limit: "16kb" }));
app.use(
  cors({
    origin: process.env.CLIENT_URL,
    credentials: true,
  }),
);

//connecting to mongodb server
const connect = async () => {
  try {
    const connectionInstance = await mongoose.connect(process.env.MONGO_URI);
    console.log("connect to DB\nHost: ", connectionInstance.connection.host);
  } catch (error) {
    console.log(error);
  }
};

app.use(clerkMiddleware());

const userAuth = () => {
  return (req, _, next) => {
    const { userId, sessionId } = getAuth(req);
    if (!userId || !sessionId) {
      const err = new Error("Unauthorized");
      err.status = 401;
      return next(err);
    }
    next();
  };
};

const client = new ImageKit({
  privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
});

app.get("/api/v1/upload", (_, res) => {
  const { token, expire, signature } =
    client.helper.getAuthenticationParameters();
  res.send({
    token,
    expire,
    signature,
    publicKey: process.env.IMAGEKIT_PUBLIC_KEY,
  });
});

app.post("/api/v1/chats", userAuth(), async (req, res) => {
  const { text } = req.body;
  const { userId } = getAuth(req);

  try {
    // create a new chat
    const newChat = await Chat.create({
      userId,
      history: [{ role: "user", parts: [{ text }] }],
    });
    // check if the chat exists in the userChat
    const userChats = await UserChats.find({ userId: userId });
    // if doesnot exists create a new userChat
    
    if (!userChats.length) {
      const newUserChat = await UserChats.create({
        userId,
        chats: [
          {
            chatId: newChat._id,
            title: text.substring(0, 40),
          },
        ],
      });
    }
    // if exists push the chat to userChat
    await UserChats.updateOne(
      { userId },
      {
        $push: {
          chats: { chatId: newChat._id, title: text.substring(0, 40) },
        },
      },
    );
    res.status(201).send(newChat._id);
  } catch (error) {
    console.log(error);
    res.status(500).json("Error Creating chat!");
  }
});

app.put("/api/v1/chats/:id", userAuth(), async (req, res) => {
  const { userId } = getAuth(req);

  const { question, answer, img } = req.body;

  const newItems = [
    ...(question
      ? [{ role: "user", parts: [{ text: question }], ...(img && { img }) }]
      : []),
    { role: "model", parts: [{ text: answer }] },
  ];

  try {
    const updatedChat = await Chat.updateOne(
      { _id: req.params?.id, userId },
      {
        $push: {
          history: {
            $each: newItems,
          },
        },
      },
    );
    res.status(200).json(updatedChat);
  } catch (error) {
    console.log(error);
    res.status(500).json("Error adding conversation");
  }
});
app.get("/api/v1/chats/:id", userAuth(), async (req, res) => {
  const { userId } = getAuth(req);
  const chatId = req.params.id;
  try {
    const chat = await Chat.findOne({ userId, _id: chatId });
    if (!chat) {
      res.status(400).json("No chats available");
    }
    res.status(200).json(chat);
  } catch (error) {
    console.log(error);
    res.status(500).json("Error fetching userchats");
  }
});

app.get("/api/v1/userChats", userAuth(), async (req, res) => {
  const { userId } = getAuth(req);
  try {
    const userChats = await UserChats.find({ userId }, { chats: 1 });
    if (!userChats) {
      res.status(400).json("No chats available");
    }
    res.status(200).json(userChats);
  } catch (error) {
    console.log(error);
    res.status(500).json("Error fetching userchats");
  }
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(401).send({ error: "Unauthorized" });
});

app.listen(port, () => {
  connect();
  console.log(`App running at:\nhttp://localhost:${port}`);
});
