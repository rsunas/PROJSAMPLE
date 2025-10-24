import { useEffect, useState } from "react";
import { useParams } from "react-router";
import useAuthUser from "../hooks/useAuthUser";
import { useQuery } from "@tanstack/react-query";
import { getStreamToken } from "../lib/api";

import {
  Channel,
  ChannelHeader,
  Chat,
  MessageInput,
  MessageList,
  Thread,
  Window,
} from "stream-chat-react";
import { StreamChat } from "stream-chat";
import toast from "react-hot-toast";

import ChatLoader from "../components/ChatLoader";
import CallButton from "../components/CallButton";

const STREAM_API_KEY = import.meta.env.VITE_STREAM_API_KEY;
const IS_DEV = import.meta.env.DEV;

const ChatPage = () => {
  const { id: targetUserId } = useParams();

  const [chatClient, setChatClient] = useState(null);
  const [channel, setChannel] = useState(null);
  const [loading, setLoading] = useState(true);

  const { authUser } = useAuthUser();

  const { data: tokenData, isLoading: tokenLoading, error: tokenError } = useQuery({
    queryKey: ["streamToken"],
    queryFn: getStreamToken,
    enabled: !!authUser, // this will run only when authUser is available
    retry: false,
  });

  const [error, setError] = useState(null);

  useEffect(() => {
    const initChat = async () => {
      if (!authUser) {
        console.warn("Chat init: authUser not ready yet");
        return;
      }
      if (!STREAM_API_KEY) {
        const msg = "Missing Stream API key (VITE_STREAM_API_KEY). Set it in frontend/.env";
        console.error(msg);
        setError(msg);
        setLoading(false);
        return;
      }
      if (tokenError) {
        console.error("Token fetch error:", tokenError);
        setError("Failed to fetch Stream token from backend.");
        setLoading(false);
        return;
      }
      if (!tokenData?.token) {
        console.warn("Chat init: token not available yet");
        return;
      }
      try {
        console.log("Initializing stream chat client...");
        const client = StreamChat.getInstance(STREAM_API_KEY);
        await client.connectUser(
          {
            id: authUser._id,
            name: authUser.fullName,
            image: authUser.profilePic,
          },
          tokenData.token
        );
        const channelId = [authUser._id, targetUserId].sort().join("-");
        const currChannel = client.channel("messaging", channelId, {
          members: [authUser._id, targetUserId],
        });
        await currChannel.watch();
        setChatClient(client);
        setChannel(currChannel);
      } catch (err) {
        console.error("Error initializing chat:", err);
        setError(err?.message || String(err));
        toast.error("Could not connect to chat. Please check console for details.");
      } finally {
        setLoading(false);
      }
    };
    initChat();
  }, [tokenData, tokenError, authUser, targetUserId]);

  const handleVideoCall = () => {
    if (channel) {
      const callUrl = `${window.location.origin}/call/${channel.id}`;

      channel.sendMessage({
        text: `I've started a video call. Join me here: ${callUrl}`,
      });

      toast.success("Video call link sent successfully!");
    }
  };

  if (loading || (!chatClient && !error) || (!channel && !error)) return <ChatLoader />;

  if (error) {
    return (
      <div className="p-6">
        <h2 className="text-xl font-semibold mb-2">Chat failed to load</h2>
        <p className="mb-4">{String(error)}</p>
        {IS_DEV && (
          <details className="text-sm text-gray-600">
            <summary>Debug info</summary>
            <pre>STREAM_API_KEY: {String(STREAM_API_KEY)}</pre>
            <pre>tokenData: {JSON.stringify(tokenData)}</pre>
            <pre>authUser: {JSON.stringify(authUser)}</pre>
          </details>
        )}
      </div>
    );
  }

  return (
    <div className="h-[93vh]">
      <Chat client={chatClient}>
        <Channel channel={channel}>
          <div className="w-full relative">
            <CallButton handleVideoCall={handleVideoCall} />
            <Window>
              <ChannelHeader />
              <MessageList />
              <MessageInput focus />
            </Window>
          </div>
          <Thread />
        </Channel>
      </Chat>
    </div>
  );
};
export default ChatPage;
