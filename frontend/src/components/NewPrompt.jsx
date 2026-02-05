import { useState, useEffect, useRef, useCallback } from "react";
import Upload from "./Upload";
import { Image } from "@imagekit/react";
import { main } from "../lib/gemini.js";
import Markdown from "react-markdown";
import { useMutation, useQueryClient } from "@tanstack/react-query";

const NewPrompt = ({ data }) => {
  const [userQuestion, setUserQuestion] = useState("");
  const [aiResponse, setAiResponse] = useState("");
  const [img, setImg] = useState({
    isLoading: false,
    error: "",
    dbData: {},
    aiData: {},
  });
  const endRef = useRef();
  const formRef = useRef();
  const [history, setHistory] = useState(data?.history || []);

  const queryClient = useQueryClient();

  useEffect(() => {
    endRef.current.scrollIntoView({ behavior: "smooth" });
  }, [data, userQuestion, aiResponse, img.dbData]);

  const mutation = useMutation({
    mutationFn: async (fullAiResponse) => {
      return fetch(`${import.meta.env.VITE_API_URL}/api/v1/chats/${data._id}`, {
        method: "PUT",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          question: userQuestion.length ? userQuestion : undefined,
          answer: fullAiResponse,
          img: img.dbData?.filePath || undefined,
        }),
      }).then((res) => res.json());
    },
    retry: false,
    onSuccess: () => {
      // Invalidate and refetch
      queryClient
        .invalidateQueries({ queryKey: ["individualChats", data._id] })
        .then(() => {
          formRef.current.reset();
          setUserQuestion("");
          setAiResponse("");
          setImg({
            isLoading: false,
            error: "",
            dbData: {},
            aiData: {},
          });
        });
    },
    onError: (error) => {
      setImg((prev) => ({ ...prev, error }));
    },
  });

  const add = useCallback(
    async (text, isInitial) => {
    if (!isInitial) setUserQuestion(text);
    setAiResponse("");

    // Build contents: image first if present, then text
    const contents = Object.entries(img?.aiData).length
      ? [img.aiData, text]
      : text;

    // Append user message to history
    setHistory((prev) => [...prev, { role: "user", parts: [{ text }] }]);
    let fullAiResponse = ""
    try {
      const generator = main(contents, history);
      for await (const chunk of generator) {
        fullAiResponse+=chunk
        setAiResponse((prev) => prev + chunk);
      }
      // Append AI response to history after stream ends
      setHistory((prev) => [
        ...prev.slice(0, -1),
        { role: "user", parts: [{ text }] },
        { role: "model", parts: [{ text: aiResponse }] },
      ]);

      mutation.mutate(fullAiResponse)
    } catch (error) {
      console.error(error);
      setAiResponse("Error generating response.");
    }
  },[aiResponse, history, img.aiData, mutation]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const text = e.target.text.value;
    if (!text) return;

    add(text, false);
  };

  // during production we dont need it'
  const hasRun = useRef();

  useEffect(() => {
    if (!hasRun.current && data?.history?.length === 1) {
      hasRun.current = true;
      add(data.history[0].parts[0].text, true);
    }
  }, [add, data.history]);

  return (
    <>
      {img.isLoading && <div>Loading...</div>}
      {img.dbData?.filePath && (
        <Image
          urlEndpoint={import.meta.env.VITE_IMAGEKIT_URL_ENDPOINT}
          src={img.dbData?.filePath}
          width={380}
          height={380}
          alt="Picture of the author"
          loading="lazy" // Use "eager" to load immediately. `lazy` is the default value
          transformation={[{ width: 380 }]}
        />
      )}
      {userQuestion && <div className="user p-3">{userQuestion}</div>}
      {aiResponse && (
        <div className="p-3">
          <Markdown>{aiResponse}</Markdown>
        </div>
      )}
      <div className="pb-24" ref={endRef}></div>
      <form
        className="mt-10 w-[50%] absolute bottom-0 bg-[#2c2937] rounded-2xl flex items-center justify-between gap-2 px-5 py-1 "
        onSubmit={handleSubmit}
        ref={formRef}
      >
        <Upload setImg={setImg} />
        <input type="file" name="file" id="file" className="hidden" />
        <input
          className="flex-1 px-1 py-3 bg-transparent border-none outline-none text-[#ececec]"
          name="text"
          placeholder="Ask me anything..."
        />
        <button
          type="submit"
          className="bg-[#605e68] rounded-full border-none cursor-pointer p-2.5 flex items-center justify-center mr-4"
        >
          <img className="w-4 h-4" src="src/assets/arrow.png" alt="" />
        </button>
      </form>
    </>
  );
};

export default NewPrompt;
