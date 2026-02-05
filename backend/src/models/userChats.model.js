import mongoose, { Schema } from "mongoose";

const userChatsSchema = new Schema(
  {
    userId: {
      type: String,
      required: true,
    },
    chats: [
      {
        chatId: {
          // type: Schema.Types.ObjectId,
          // ref: "Chat",
          // required: true,
          type: String,
          required: true
        },
        title: {
          type: String,
          required: true,
        },
        createdAt: {
          type: Date,
          default: Date.now(),
        },
      },
    ],
  },
  { timestamps: true },
);

export const UserChats = mongoose.model("UserChats", userChatsSchema);
