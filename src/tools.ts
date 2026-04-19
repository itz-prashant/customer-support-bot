import { tool } from "@langchain/core/tools";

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