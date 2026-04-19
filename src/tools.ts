import { tool } from "@langchain/core/tools";
import { createRetrieverTool } from "@langchain/classic/tools/retriever";
import { vectorStore } from "./indexDocs";


export const getOffer = tool(
    () => {

        return JSON.stringify([
            {
                code: 'Launch',
                discount_percens: 30
            },
            {
                code: 'FIRST_20',
                discount_percens: 20
            }
        ])
    },
    {
        name: "offer_query_tool",
        description: "Call this tool to get the available discounts and offer.",
    }
);

const retriever = vectorStore.asRetriever()

export const kbRetriverTool = createRetrieverTool(
  retriever,
  {
    name: "retrieve_learning_knowledge_base",
    description: 'Search and return information about syllabus, courses, FAQs, career doubts.',
  }
);