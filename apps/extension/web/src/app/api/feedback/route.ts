import { getRequestDB } from "@/server/db";
import { feedbacks } from "@/server/db/schema";
import { NextResponse } from "next/server";

export interface FeedbackPayload {
  type: "thumbs_down" | "complaint";
  url: string;
  sessionId: string;
  messages: Array<{
    actor: string;
    content: string;
    timestamp: number;
  }>;
  targetMessage?: {
    actor: string;
    content: string;
    timestamp: number;
  };
  userFeedback?: string;
  userId?: string;
  timestamp: number;
}
export async function POST(req: Request) {
  try {
    const db = await getRequestDB();
    const body = (await req.json()) as FeedbackPayload;
    // Basic validation
    if (!body.type || !body.messages) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    // Production mode: store in database
    try {
      await db.insert(feedbacks).values({
        userId: body.userId,
        type: body.type,
        url: body.url,
        sessionId: body.sessionId,
        messages: body.messages,
        targetMessage: body.targetMessage,
        userFeedback: body.userFeedback
      });
    } catch (dbError) {
      console.error("Database error:", dbError);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to process feedback:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
