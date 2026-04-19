import { MessagesValue, StateSchema } from "@langchain/langgraph";
import z from "zod";

export const State = new StateSchema({
    messages: MessagesValue,
    nextRepresentative: z.string()
})