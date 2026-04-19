import { END, START, StateGraph, type ConditionalEdgeRouter, type GraphNode } from "@langchain/langgraph";
import { State } from "./state";
import { model } from "./model";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";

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

const marketingSupport: GraphNode<typeof State> = (state) => {
    console.log('handling by marketing:', )
  return state;
}

const learningSupport: GraphNode<typeof State> = (state) => {
    console.log('handling by learning:', )
  return state;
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

const graph = new StateGraph(State)
  .addNode("frontDeskSupport", frontDeskSupport)
  .addNode("marketingSupport", marketingSupport)
  .addNode("learningSupport", learningSupport)
  .addEdge('marketingSupport', END)
  .addEdge('learningSupport', END)
  .addEdge(START, "frontDeskSupport")
  .addConditionalEdges("frontDeskSupport", whoIsNext,{
    marketingSupport: 'marketingSupport',
    learningSupport: 'learningSupport',
    [END]: END
  })
  .compile()

async function main() {
    const stream = await graph.stream({
        messages: new HumanMessage('I have 1 year of experience, whick course is best for me can you recommend?')
    })

    for await (const value of stream){
        console.log('___step___')
        console.log(value)
        console.log('___step___')
    }
}  

main()
