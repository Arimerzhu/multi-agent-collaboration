import type { TreeNode } from '@/engine/types'

/**
 * Sample workflow tree for testing the mindmap engine.
 * Represents a multi-agent orchestration pipeline.
 */
export function createSampleWorkflow(): TreeNode {
  const root: TreeNode = {
    id: 'root',
    label: '智能体编排\n需求分析流程',
    children: [],
    parent: null,
    depth: 0,
    preorderIndex: 0,
    agentType: 'orchestrator',
    status: 'running',
  }

  const phase1: TreeNode = {
    id: 'phase1',
    label: '阶段一\n需求收集',
    children: [],
    parent: root,
    depth: 1,
    preorderIndex: 0,
    agentType: 'planner',
    status: 'completed',
  }

  const phase2: TreeNode = {
    id: 'phase2',
    label: '阶段二\n任务分解',
    children: [],
    parent: root,
    depth: 1,
    preorderIndex: 0,
    agentType: 'planner',
    status: 'running',
  }

  const phase3: TreeNode = {
    id: 'phase3',
    label: '阶段三\n代码实现',
    children: [],
    parent: root,
    depth: 1,
    preorderIndex: 0,
    agentType: 'executor',
    status: 'pending',
  }

  const phase4: TreeNode = {
    id: 'phase4',
    label: '阶段四\n测试验证',
    children: [],
    parent: root,
    depth: 1,
    preorderIndex: 0,
    agentType: 'evaluator',
    status: 'pending',
  }

  const phase5: TreeNode = {
    id: 'phase5',
    label: '阶段五\n部署上线',
    children: [],
    parent: root,
    depth: 1,
    preorderIndex: 0,
    agentType: 'deployer',
    status: 'pending',
  }

  root.children = [phase1, phase2, phase3, phase4, phase5]

  // Phase 1 sub-tasks
  const p1a: TreeNode = {
    id: 'p1a',
    label: '用户访谈\n收集原始需求',
    children: [],
    parent: phase1,
    depth: 2,
    preorderIndex: 0,
    agentType: 'interviewer',
    status: 'completed',
  }
  const p1b: TreeNode = {
    id: 'p1b',
    label: '需求文档\n编写PRD',
    children: [],
    parent: phase1,
    depth: 2,
    preorderIndex: 0,
    agentType: 'writer',
    status: 'completed',
  }
  phase1.children = [p1a, p1b]

  // Phase 2 sub-tasks
  const p2a: TreeNode = {
    id: 'p2a',
    label: '架构设计\n技术方案',
    children: [],
    parent: phase2,
    depth: 2,
    preorderIndex: 0,
    agentType: 'architect',
    status: 'completed',
  }
  const p2b: TreeNode = {
    id: 'p2b',
    label: '任务拆分\n分配子任务',
    children: [],
    parent: phase2,
    depth: 2,
    preorderIndex: 0,
    agentType: 'planner',
    status: 'running',
  }
  const p2c: TreeNode = {
    id: 'p2c',
    label: '资源评估\n时间估算',
    children: [],
    parent: phase2,
    depth: 2,
    preorderIndex: 0,
    agentType: 'analyst',
    status: 'pending',
  }
  phase2.children = [p2a, p2b, p2c]

  // Phase 3 sub-tasks
  const p3a: TreeNode = {
    id: 'p3a',
    label: '前端开发\nUI组件',
    children: [],
    parent: phase3,
    depth: 2,
    preorderIndex: 0,
    agentType: 'coder',
    status: 'pending',
  }
  const p3b: TreeNode = {
    id: 'p3b',
    label: '后端开发\nAPI接口',
    children: [],
    parent: phase3,
    depth: 2,
    preorderIndex: 0,
    agentType: 'coder',
    status: 'pending',
  }
  const p3c: TreeNode = {
    id: 'p3c',
    label: '代码审查\n质量检查',
    children: [],
    parent: phase3,
    depth: 2,
    preorderIndex: 0,
    agentType: 'reviewer',
    status: 'pending',
  }
  phase3.children = [p3a, p3b, p3c]

  // Phase 4 sub-tasks
  const p4a: TreeNode = {
    id: 'p4a',
    label: '单元测试\n覆盖率>90%',
    children: [],
    parent: phase4,
    depth: 2,
    preorderIndex: 0,
    agentType: 'tester',
    status: 'pending',
  }
  const p4b: TreeNode = {
    id: 'p4b',
    label: '集成测试\n端到端验证',
    children: [],
    parent: phase4,
    depth: 2,
    preorderIndex: 0,
    agentType: 'tester',
    status: 'pending',
  }
  phase4.children = [p4a, p4b]

  // Phase 5 sub-tasks
  const p5a: TreeNode = {
    id: 'p5a',
    label: '构建打包\nDocker镜像',
    children: [],
    parent: phase5,
    depth: 2,
    preorderIndex: 0,
    agentType: 'devops',
    status: 'pending',
  }
  const p5b: TreeNode = {
    id: 'p5b',
    label: '灰度发布\n监控告警',
    children: [],
    parent: phase5,
    depth: 2,
    preorderIndex: 0,
    agentType: 'devops',
    status: 'pending',
  }
  phase5.children = [p5a, p5b]

  return root
}
