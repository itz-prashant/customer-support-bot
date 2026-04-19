import readline from "node:readline/promises"
import { END, MemorySaver, START, StateGraph, type ConditionalEdgeRouter, type GraphNode } from "@langchain/langgraph";
import { State } from "./state";
import { model } from "./model";
import { AIMessage, HumanMessage, SystemMessage } from "@langchain/core/messages";
import { getOffer, kbRetriverTool } from "./tools";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { stdin, stdout } from "node:process";

const marketingTools = [getOffer]
const marketingToolNode = new ToolNode(marketingTools)

const learningTools = [kbRetriverTool]
const learningToolNode = new ToolNode(learningTools)

const checkPointer = new MemorySaver()

const frontDeskSupport: GraphNode<typeof State> = async (state) => {
  const SYSTEM_PROMPT = `You are frontline support staff for Coder's Gyan, an ed-tech company that helps software developers excel in their careers through practical webdevelopment and Generative AI courses.
  Be concise in your responses. 
  You can chat with students and help them with basic questions, but if the student is having a marketing or learning support query, 
  do not try to answer the question directly or gather information. 
  Instead, immediately transfer them to the marketing team(promo codes, discounts, offers, and special campaigns) or learning support team(courses, syllabus coverage, learning paths, and study strategies) by asking the user to hold for a moment. 
  Otherwise, just respond conversationally.`;

  const supportResponse = await model.invoke([
    new SystemMessage(SYSTEM_PROMPT),
    ...state.messages,
  ]);

  const CATEGORIZATION_SYSTEM_PROMPT = `You are an expert customer support routing system.
    Your job is to detect whether a customer support representative is routing a user to a marketing team or learning support team, or if they are just responding conversationally.`;

  const CATEGORIZATION_HUMAN_PROMPT = `The previous conversation is an interaction between a customer support representative and a user.
Extract whether the representative is routing the user to a marketing team or learning support team, or whether they are just responding conversationally.
Respond with a JSON object containing a single key called "nextRepresentative" with one of the following values:

If they want to route the user to the marketing team, respond with "MARKETING".
If they want to route the user to the learning support team, respond with "LEARNING".
Otherwise, respond only with the word "RESPOND".`;

const categorizationResponse = await model.invoke([
    new SystemMessage(CATEGORIZATION_SYSTEM_PROMPT),
    ...state.messages,
    supportResponse,
    {
        role: 'user',
        content: CATEGORIZATION_HUMAN_PROMPT

    },
    // new HumanMessage(CATEGORIZATION_HUMAN_PROMPT)  
], {
    response_format: {
        type :'json_object'
    }
})

const categorizationOutput = JSON.parse(categorizationResponse.content as string)

return {
    messages: [supportResponse],
    nextRepresentative: categorizationOutput.nextRepresentative
}
};

const marketingSupport: GraphNode<typeof State> = async (state) => {
  console.log('handling by marketing:', )
  const llmWithTools = model.bindTools(marketingTools)

  const SYSTEM_PROMPT = `You are part of the Marketing Team at Coder's Gyan, an ed-tech company that helps software developers excel in their careers through practical web development and Generative AI courses.
You specialize in handling questions about promo codes, discounts, offers, and special campaigns.
Answer clearly, concisely, and in a friendly manner.
Politely redirect the student to the correct team for queries outside promotions (course content, learning paths, study strategies).
Important: Answer only using given context, else say I don't have enough information about it`

let trimmedHistory = state.messages;

if(trimmedHistory.at(-1)?.getType()=== 'ai'){
    trimmedHistory = trimmedHistory.slice(0, -1)
}

    const marketingResponse = await llmWithTools.invoke([
        new SystemMessage(SYSTEM_PROMPT),
        ...trimmedHistory
    ])

  return {
    messages: [marketingResponse]
  };
}

const learningSupport: GraphNode<typeof State> = async (state) => {
        const SYSTEM_PROMPT = `You are part of the Learning Support Team at Coder's Gyan, an ed-tech company that helps software developers excel in their careers through practical web development and Generative AI courses.
You assist students with questions about available courses, syllabus coverage, learning paths, and study strategies.
Keep your answers concise, clear, and supportive. Strictly use information from retrived context for answering queries. If the query is about learning issues, politely redirect the student to the respective team.
Important: Call retrieve_learning_knowledge_base max 3 times if the tool result is not relevant to original query.`;

let trimmedHistory = state.messages

if(trimmedHistory.at(-1)?.getType() == 'ai'){
    trimmedHistory = trimmedHistory.slice(0, -1)
}

const llmWithTools = model.bindTools(learningTools)

const learningResponse = await llmWithTools.invoke([
        new SystemMessage(SYSTEM_PROMPT),
        ...trimmedHistory
    ])

  return {
    messages: [learningResponse]
  };

}

const whoIsNext: ConditionalEdgeRouter<typeof State> = (state)=>{

    if(state.nextRepresentative.includes('MARKETING')){
        return 'marketingSupport'
    }else if (state.nextRepresentative.includes('LEARNING')){
        return 'learningSupport'
    }else if(state.nextRepresentative.includes('RESPOND')){
        return END
    }else{
        return END
    }
}

const isMarketingTool: ConditionalEdgeRouter<typeof State>= (state)=>{
    const lastMessage = state.messages[state.messages.length -1] as AIMessage

    if(lastMessage.tool_calls?.length){
        return 'marketingTools'
    }

    return END
}

const isLearningTool: ConditionalEdgeRouter<typeof State>= (state)=>{
    const lastMessage = state.messages[state.messages.length -1] as AIMessage

    if(lastMessage.tool_calls?.length){
        return 'learningTools'
    }

    return END
}

const graph = new StateGraph(State)
  .addNode("frontDeskSupport", frontDeskSupport)
  .addNode("marketingSupport", marketingSupport)
  .addNode("learningSupport", learningSupport)
  .addNode('marketingTools', marketingToolNode)
  .addNode('learningTools', learningToolNode)
  .addEdge('marketingTools', 'marketingSupport')
  .addEdge('learningTools', 'learningSupport')
  .addEdge(START, "frontDeskSupport")
  .addConditionalEdges("frontDeskSupport", whoIsNext,{
    marketingSupport: 'marketingSupport',
    learningSupport: 'learningSupport',
    [END]: END
  })
  .addConditionalEdges('marketingSupport',isMarketingTool,{
    marketingTools: 'marketingTools',
    [END]: END
  })
  .addConditionalEdges('learningSupport', isLearningTool, {
    learningTools: 'learningTools',
    [END]: END
  })
  .compile({checkpointer: checkPointer})

async function main() {
    const rl = readline.createInterface({input:process.stdin, output: process.stdout})

    while(true){
        const userInput = await rl.question("you: ")

        if(userInput == 'bye') break

        const result = await graph.invoke({
        messages: new HumanMessage(userInput)

    }, {configurable: {thread_id: 1}})

   console.log("Assistant: ", result.messages.at(-1)?.content)
    }

    rl.close()
}  

main()
