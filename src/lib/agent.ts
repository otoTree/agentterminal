import { invoke } from "@tauri-apps/api/core";
import { AIConfig } from "../components/AIConfigManager";

export interface Message {
  role: 'user' | 'agent';
  content: string;
  type?: 'text' | 'command' | 'result' | 'stop' | 'ask_user';
  rawContent?: string;
}

export interface AgentOptions {
  activeConfig: AIConfig;
  activeTabId: string;
  onMessage: (message: Message) => void;
}

export class AgentExecutor {
  private activeConfig: AIConfig;
  private activeTabId: string;
  private onMessage: (message: Message) => void;

  constructor(options: AgentOptions) {
    this.activeConfig = options.activeConfig;
    this.activeTabId = options.activeTabId;
    this.onMessage = options.onMessage;
  }

  private async callAI(currentMessages: Message[]) {
    const output: string = await invoke('get_terminal_output', { id: this.activeTabId });

    const systemPrompt = `你是一个强大的终端助手。你可以查看用户的终端输出并执行指令来解决用户的问题。
当前终端输出如下（仅展示最后 50000 字符）：
\`\`\`
${output}
\`\`\`

你可以通过以下指令与环境交互：
1. \`RUN_COMMAND: 命令\` - 执行终端命令。
2. \`READ_FILE: 路径\` - 读取本地或远程文件内容。
3. \`STOP: 原因\` - 当你完成任务或无法继续时，使用此指令主动停止并告知原因。
4. \`ASK_USER: 问题\` - 当你需要用户提供额外信息、决策或进行手动操作时，使用此指令。

请注意：
1. **核心原则：专注于用户当前的需求。** 仅执行为完成用户明确要求的任务所必需的操作。
2. **禁止擅自探索：** 除非用户明确要求，否则不要执行诸如遍历目录、查看无关配置文件、或在任务完成后继续进行额外的检查等操作。
3. 始终保持简洁，不要输出冗长的解释。
4. 只有在确定需要执行命令或读取文件时才使用指令。
5. 如果终端输出或文件内容中已经包含用户所需的信息，请直接回答并停止，不要再次执行指令。
6. 每次只发一个指令，等待结果返回后再决定下一步。
7. 请使用中文回答用户的问题，但保持指令前缀 \`RUN_COMMAND:\` 和 \`READ_FILE:\` 不变。`;

    const response = await fetch(`${this.activeConfig.base_url}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.activeConfig.api_key}`
      },
      body: JSON.stringify({
        model: this.activeConfig.model,
        messages: [
          { role: 'system', content: systemPrompt },
          ...currentMessages.map(m => ({ 
            role: m.role === 'agent' ? 'assistant' : 'user', 
            content: m.rawContent || m.content 
          }))
        ],
        temperature: 0.3
      })
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error?.message || `请求失败: ${response.status}`);
    }

    const data = await response.json();
    return data.choices[0].message.content;
  }

  public async execute(userInput: string, history: Message[]) {
    const userMessage: Message = { role: 'user', content: userInput };
    let agentMessages = [...history, userMessage];
    
    let loopCount = 0;
    const maxLoops = 10;

    try {
      while (loopCount < maxLoops) {
        const aiResponse = await this.callAI(agentMessages);
        
        // 解析指令
        const commandRegex = /RUN_COMMAND:\s*([\s\S]*?)(?:\n|$)/i;
        const readFileRegex = /READ_FILE:\s*([\s\S]*?)(?:\n|$)/i;
        const stopRegex = /STOP:\s*([\s\S]*?)(?:\n|$)/i;
        const askUserRegex = /ASK_USER:\s*([\s\S]*?)(?:\n|$)/i;
        
        const commandMatch = aiResponse.match(commandRegex);
        const readFileMatch = aiResponse.match(readFileRegex);
        const stopMatch = aiResponse.match(stopRegex);
        const askUserMatch = aiResponse.match(askUserRegex);

        if (stopMatch) {
          const reason = stopMatch[1].trim();
          const cleanResponse = aiResponse.replace(stopRegex, '').trim();
          if (cleanResponse) {
            this.onMessage({ role: 'agent', content: cleanResponse, rawContent: aiResponse, type: 'text' });
          }
          this.onMessage({ role: 'agent', content: reason, type: 'stop' });
          break;
        }

        if (askUserMatch) {
          const question = askUserMatch[1].trim();
          const cleanResponse = aiResponse.replace(askUserRegex, '').trim();
          if (cleanResponse) {
            this.onMessage({ role: 'agent', content: cleanResponse, rawContent: aiResponse, type: 'text' });
          }
          this.onMessage({ role: 'agent', content: question, type: 'ask_user' });
          break;
        }

        if (commandMatch) {
          let cmd = commandMatch[1].trim().replace(/^`+|`+$/g, '');
          const cleanResponse = aiResponse.replace(commandRegex, '').trim();
          
          if (cleanResponse) {
            this.onMessage({ 
              role: 'agent', 
              content: cleanResponse,
              type: 'text',
              rawContent: aiResponse 
            });
          }
          
          this.onMessage({ 
            role: 'agent', 
            content: cmd, 
            type: 'command',
            rawContent: `RUN_COMMAND: ${cmd}`
          });

          agentMessages.push({ role: 'agent', content: aiResponse });

          // 执行命令
          await invoke('write_pty', { id: this.activeTabId, data: cmd + '\n' });
          
          // 等待命令执行并获取输出
          await new Promise(resolve => setTimeout(resolve, 1500));
          const newOutput: string = await invoke('get_terminal_output', { id: this.activeTabId });
          
          agentMessages.push({ 
            role: 'user', 
            content: `终端最新输出:\n${newOutput.slice(-2000)}` 
          });
          
          loopCount++;
          continue;
        } 
        
        if (readFileMatch) {
          let path = readFileMatch[1].trim().replace(/^`+|`+$/g, '');
          const cleanResponse = aiResponse.replace(readFileRegex, '').trim();

          if (cleanResponse) {
            this.onMessage({ 
              role: 'agent', 
              content: cleanResponse,
              type: 'text',
              rawContent: aiResponse 
            });
          }

          this.onMessage({ 
            role: 'agent', 
            content: path, 
            type: 'command',
            rawContent: `READ_FILE: ${path}`
          });

          agentMessages.push({ role: 'agent', content: aiResponse });

          try {
            const fileContent: string = await invoke('agent_read_file', { id: this.activeTabId, path });
            agentMessages.push({ 
              role: 'user', 
              content: `文件内容 (${path}):\n${fileContent.slice(0, 10000)}${fileContent.length > 10000 ? '\n...(内容已截断)' : ''}` 
            });
          } catch (e) {
            agentMessages.push({ 
              role: 'user', 
              content: `读取文件失败: ${e}` 
            });
          }
          
          loopCount++;
          continue;
        }

        // 如果没有指令，说明 Agent 已经完成了回答
        this.onMessage({ role: 'agent', content: aiResponse, type: 'text' });
        break;
      }

      if (loopCount >= maxLoops) {
        this.onMessage({ role: 'agent', content: "Agent 连续执行次数达到上限。" });
      }

    } catch (error) {
      this.onMessage({ role: 'agent', content: `发生错误: ${error instanceof Error ? error.message : String(error)}` });
    }
  }
}
