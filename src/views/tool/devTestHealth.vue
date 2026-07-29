<template>
  <div class="health-page">
    <a-card :bordered="false" class="health-filter-card">
      <div class="filter-toolbar">
        <div class="filter-item project-filter">
          <label class="field-label">项目名称</label>
          <a-select
            class="filter-control"
            show-search
            placeholder="请选择项目"
            option-filter-prop="children"
            :value="selectedProjectId"
            :options="projectOptions"
            :loading="projectLoading"
            :dropdown-style="{ maxHeight: '260px', overflow: 'auto' }"
            @focus="fetchProjects"
            @change="handleProjectChange"
          />
        </div>

        <div class="filter-item requirement-filter">
          <label class="field-label">需求范围</label>
          <a-select
            class="filter-control"
            placeholder="请选择需求"
            show-search
            option-filter-prop="label"
            :filter-option="filterRequirementOption"
            :value="selectedRequirementId"
            :options="requirementOptions"
            :loading="requirementLoading"
            :disabled="!selectedProjectId"
            :dropdown-style="{ maxHeight: '320px', overflow: 'auto' }"
            @change="handleRequirementChange"
          />
        </div>

        <div class="button-filter">
          <a-button
            class="reload-btn"
            :loading="requirementLoading"
            :disabled="!selectedProjectId || analyzing"
            @click="refreshRequirements"
          >
            <a-icon v-if="!requirementLoading" type="reload" />
            刷新需求
          </a-button>
          <a-button
            type="primary"
            class="analysis-btn"
            :loading="analyzing"
            :disabled="!canAnalyze"
            @click="runAnalysis"
          >
            <a-icon v-if="!analyzing" type="line-chart" />
            {{ analyzing ? '分析中...' : '进行分析' }}
          </a-button>
        </div>
      </div>
    </a-card>

    <a-card
      :bordered="false"
      class="health-result-card"
      :body-style="{ padding: 0, height: '100%', minHeight: 0, display: 'flex', flexDirection: 'column' }"
    >
      <div class="result-table-wrap">
        <table class="health-table">
          <colgroup>
            <col style="width: 10.5%">
            <col style="width: 26.5%">
            <col style="width: 10%">
            <col style="width: 16%">
            <col style="width: 16%">
            <col style="width: 11%">
            <col style="width: 5%">
            <col style="width: 5%">
          </colgroup>
          <thead>
            <tr>
              <th>需求ID</th>
              <th>需求标题</th>
              <th>状态</th>
              <th>研发周期</th>
              <th>测试周期</th>
              <th>研发测试周期比</th>
              <th colspan="2">参考结果</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="row in analysisRows">
              <tr :key="row.requirementIdentifier" class="summary-row">
                <td class="id-cell">{{ row.requirementId }}</td>
                <td class="name-cell">
                  <a
                    v-if="row.workitemUrl"
                    :href="row.workitemUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {{ row.requirementName }}
                  </a>
                  <span v-else>{{ row.requirementName }}</span>
                </td>
                <td>{{ row.requirementStatus }}</td>
                <td>
                  <button type="button" class="period-link" @click="toggleDetail(row, 'dev')">
                    {{ row.devPeriodText }}
                  </button>
                </td>
                <td>
                  <button type="button" class="period-link" @click="toggleDetail(row, 'test')">
                    {{ row.testPeriodText }}
                  </button>
                </td>
                <td class="ratio-cell">{{ row.devTestRatio }}</td>
                <td colspan="2"><span class="health-tag">{{ row.analysisReference }}</span></td>
              </tr>
              <tr v-if="isDetailExpanded(row, 'dev')" :key="`${row.requirementIdentifier}-dev`" class="detail-row">
                <td colspan="8">
                  <div class="detail-panel">
                    <div class="detail-title">研发周期明细</div>
                    <div class="detail-summary">
                      <span>总工时：{{ row.devPeriod.totalHours }} 小时</span>
                    </div>
                    <table class="detail-table">
                      <colgroup>
                        <col style="width: 10.5%">
                        <col style="width: 26.5%">
                        <col style="width: 10%">
                        <col style="width: 16%">
                        <col style="width: 16%">
                        <col style="width: 11%">
                        <col style="width: 5%">
                        <col style="width: 5%">
                      </colgroup>
                      <thead>
                        <tr>
                          <th>角色</th>
                          <th>负责人</th>
                          <th>实际工时</th>
                          <th>工作周期</th>
                          <th>工作日天数</th>
                          <th colspan="3" class="table-spacer"></th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr v-for="detail in row.devPeriod.details" :key="`${row.requirementIdentifier}-dev-${detail.owner}-${detail.dateRange}`">
                          <td>{{ detail.role }}</td>
                          <td>{{ detail.owner }}</td>
                          <td>{{ detail.actualTime }} 小时</td>
                          <td>{{ detail.dateRange }}</td>
                          <td>{{ detail.workDays }} 天</td>
                          <td colspan="3" class="table-spacer"></td>
                        </tr>
                        <tr v-if="!row.devPeriod.details.length">
                          <td colspan="8" class="empty-cell">暂无研发周期明细</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </td>
              </tr>
              <tr v-if="isDetailExpanded(row, 'test')" :key="`${row.requirementIdentifier}-test`" class="detail-row">
                <td colspan="8">
                  <div class="detail-panel">
                    <div class="detail-title">测试周期明细</div>
                    <div class="detail-summary">
                      <span>关联 Bug：{{ row.testPeriod.bugCount || row.bugCount || 0 }} 个</span>
                    </div>
                    <table class="detail-table">
                      <colgroup>
                        <col style="width: 10.5%">
                        <col style="width: 26.5%">
                        <col style="width: 10%">
                        <col style="width: 16%">
                        <col style="width: 16%">
                        <col style="width: 11%">
                        <col style="width: 5%">
                        <col style="width: 5%">
                      </colgroup>
                      <thead>
                        <tr>
                          <th>角色</th>
                          <th>负责人</th>
                          <th>Bug数量</th>
                          <th>工作周期</th>
                          <th>工作日天数</th>
                          <th colspan="3" class="table-spacer"></th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr v-for="detail in row.testPeriod.details" :key="`${row.requirementIdentifier}-test-${detail.owner}`">
                          <td>{{ detail.role }}</td>
                          <td>{{ detail.owner }}</td>
                          <td>
                            <button type="button" class="bug-count-link" @click="toggleBugList(row, detail)">
                              {{ detail.bugCount }}
                            </button>
                          </td>
                          <td>{{ detail.dateRange }}</td>
                          <td>{{ detail.workDays }} 天</td>
                          <td colspan="3" class="table-spacer"></td>
                        </tr>
                        <tr v-if="!row.testPeriod.details.length">
                          <td colspan="8" class="empty-cell">暂无关联 Bug 数据</td>
                        </tr>
                      </tbody>
                    </table>
                    <div v-if="isBugListExpanded(row)" class="bug-list-panel">
                      <div class="detail-title">Bug列表明细</div>
                      <table class="detail-table bug-detail-table">
                        <colgroup>
                          <col style="width: 10.5%">
                          <col style="width: 26.5%">
                          <col style="width: 10%">
                          <col style="width: 16%">
                          <col style="width: 16%">
                          <col style="width: 11%">
                          <col style="width: 5%">
                          <col style="width: 5%">
                        </colgroup>
                        <thead>
                          <tr>
                            <th>Bug ID</th>
                            <th>Bug标题</th>
                            <th>状态</th>
                            <th>优先级</th>
                            <th>负责人</th>
                            <th>验证人</th>
                            <th colspan="2">创建日期</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr v-for="bug in pagedActiveBugRows(row)" :key="`${row.requirementIdentifier}-bug-${bug.bugId}`">
                            <td class="id-cell">{{ bug.bugId }}</td>
                            <td class="bug-name-cell">
                              <a v-if="bug.url" :href="bug.url" target="_blank" rel="noopener noreferrer">{{ bug.bugName }}</a>
                              <span v-else>{{ bug.bugName }}</span>
                            </td>
                            <td>{{ bug.status }}</td>
                            <td>{{ bug.priority }}</td>
                            <td>{{ bug.assignee }}</td>
                            <td>{{ bug.verifier }}</td>
                            <td colspan="2">{{ bug.createTime }}</td>
                          </tr>
                          <tr v-if="!activeBugRows(row).length">
                            <td colspan="8" class="empty-cell">暂无 Bug 明细</td>
                          </tr>
                        </tbody>
                      </table>
                      <div class="bug-pagination-bar">
                        <span>共 {{ activeBugRows(row).length }} 条，每页 {{ bugPageSize }} 条</span>
                        <div class="pagination-actions">
                          <a-button size="small" :disabled="activeBugPage(row) <= 1" @click="changeBugPage(row, activeBugPage(row) - 1)">上一页</a-button>
                          <span>{{ activeBugPage(row) }} / {{ activeBugTotalPages(row) }}</span>
                          <a-button size="small" :disabled="activeBugPage(row) >= activeBugTotalPages(row)" @click="changeBugPage(row, activeBugPage(row) + 1)">下一页</a-button>
                        </div>
                      </div>
                    </div>
                  </div>
                </td>
              </tr>
            </template>
            <tr v-if="!analysisRows.length">
              <td colspan="8" class="empty-cell">
                {{ analyzing ? '正在分析，请稍候...' : '请选择需求并点击进行分析' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </a-card>
  </div>
</template>

<script>
import { postAction } from '@/api/manage'

const ORGANIZATION_ID = '64bde4dca0c93ee744686327'
const API_BASE_URL = `${window.location.protocol}//${window.location.hostname}:8080/qaPlatform/aliyun`
const YUNXIAO_TOKEN = 'pt-xKIboN2cltp2ICeM34Ct9bZZ_677a328a-167e-46fd-b90f-c590a30b3d28'
const LONG_REQUEST_CONFIG = { timeout: 180000 }

export default {
  name: 'DevTestHealth',
  data () {
    return {
      projectLoading: false,
      requirementLoading: false,
      analyzing: false,
      projects: [],
      requirements: [],
      selectedProjectId: undefined,
      selectedProjectSpaceId: undefined,
      selectedRequirementId: undefined,
      analysisRows: [],
      expandedMap: {},
      bugListMap: {},
      bugPageMap: {},
      bugPageSize: 10
    }
  },

  computed: {
    projectOptions () {
      return this.projects.map(project => ({
        key: project.id,
        value: project.id,
        label: project.name
      }))
    },

    requirementOptions () {
      return this.requirements.map(item => ({
        key: item.id,
        value: item.id,
        label: `${item.serialNumber || item.id} ${item.subject || '-'}`
      }))
    },

    canAnalyze () {
      return !!this.selectedProjectId && !!this.selectedRequirementId && !this.requirementLoading
    }
  },

  created () {
    this.fetchProjects()
  },

  methods: {
    getYunxiaoToken () {
      return localStorage.getItem('yunxiaoToken') || localStorage.getItem('YUNXIAO_TOKEN') || YUNXIAO_TOKEN
    },

    async fetchProjects () {
      if (this.projectLoading) {
        return
      }
      this.projectLoading = true
      try {
        const response = await postAction(`${API_BASE_URL}/searchProjectByAliyun`, {
          organizationId: ORGANIZATION_ID,
          token: this.getYunxiaoToken(),
          page: 1,
          perPage: 100
        })
        if (response.status === 'SUCCESS') {
          this.projects = (response.data || []).map(item => ({
            id: item.id,
            name: item.name,
            spaceId: item.id
          }))
          this.setDefaultProject()
        } else {
          this.$message.error(response.data || response.msg || '项目列表获取失败')
        }
      } catch (error) {
        this.$message.error(error.message || '项目列表获取失败')
      } finally {
        this.projectLoading = false
      }
    },

    setDefaultProject () {
      const selectedProject = this.projects.find(project => project.id === this.selectedProjectId)
      if (selectedProject) {
        this.selectedProjectSpaceId = selectedProject.spaceId
        return
      }
      const defaultProject = this.projects.find(project => project.name === 'D&B') || this.projects[0]
      if (!defaultProject) {
        return
      }
      this.selectedProjectId = defaultProject.id
      this.selectedProjectSpaceId = defaultProject.spaceId
      this.fetchRequirements()
    },

    handleProjectChange (projectId) {
      const project = this.projects.find(item => item.id === projectId)
      this.selectedProjectId = projectId
      this.selectedProjectSpaceId = project ? project.spaceId : projectId
      this.selectedRequirementId = undefined
      this.requirements = []
      this.analysisRows = []
      this.expandedMap = {}
      this.bugListMap = {}
      this.bugPageMap = {}
      if (projectId) {
        this.fetchRequirements()
      }
    },

    handleRequirementChange (value) {
      this.selectedRequirementId = value
    },

    refreshRequirements () {
      this.selectedRequirementId = undefined
      this.requirements = []
      this.analysisRows = []
      this.expandedMap = {}
      this.bugListMap = {}
      this.bugPageMap = {}
      this.fetchRequirements()
    },

    async fetchRequirements () {
      if (!this.selectedProjectId || this.requirementLoading) {
        return
      }
      this.requirementLoading = true
      try {
        const response = await postAction(`${API_BASE_URL}/searchRequirementWorkitemsByAliyun`, {
          organizationId: ORGANIZATION_ID,
          token: this.getYunxiaoToken(),
          spaceId: this.selectedProjectSpaceId || this.selectedProjectId,
          onlyWithEffort: true,
          forceRefresh: true,
          page: 1,
          perPage: 100,
          orderBy: 'gmtCreate',
          sort: 'desc'
        }, LONG_REQUEST_CONFIG)
        if (response.status === 'SUCCESS') {
          const data = response.data || {}
          this.requirements = Array.isArray(data.list) ? data.list : []
          this.selectedRequirementId = undefined
        } else {
          this.$message.error(response.data || response.msg || '需求列表获取失败')
        }
      } catch (error) {
        this.$message.error(error.message || '需求列表获取失败')
      } finally {
        this.requirementLoading = false
      }
    },

    async runAnalysis () {
      if (!this.canAnalyze) {
        return
      }
      this.analyzing = true
      this.expandedMap = {}
      this.bugListMap = {}
      this.bugPageMap = {}
      try {
        const response = await postAction(`${API_BASE_URL}/analyzeDevTestHealthByAliyun`, {
          organizationId: ORGANIZATION_ID,
          token: this.getYunxiaoToken(),
          spaceId: this.selectedProjectSpaceId || this.selectedProjectId,
          requirementIds: [this.selectedRequirementId],
          forceRefresh: false,
          page: 1,
          perPage: 100,
          orderBy: 'gmtCreate',
          sort: 'desc'
        }, LONG_REQUEST_CONFIG)
        if (response.status === 'SUCCESS') {
          const data = response.data || {}
          this.analysisRows = Array.isArray(data.list) ? data.list : []
          this.$message.success('分析完成')
        } else {
          this.$message.error(response.data || response.msg || '分析失败')
        }
      } catch (error) {
        this.$message.error(error.message || '分析失败')
      } finally {
        this.analyzing = false
      }
    },

    toggleDetail (row, type) {
      const key = this.getExpandKey(row, type)
      this.$set(this.expandedMap, key, !this.expandedMap[key])
    },

    toggleBugList (row, detail) {
      const key = row.requirementIdentifier
      const current = this.bugListMap[key]
      const nextValue = current === detail.owner ? '' : detail.owner
      this.$set(this.bugListMap, key, nextValue)
      this.$set(this.bugPageMap, key, 1)
    },

    isBugListExpanded (row) {
      return !!this.bugListMap[row.requirementIdentifier]
    },

    activeBugRows (row) {
      const owner = this.bugListMap[row.requirementIdentifier]
      const bugs = row.testPeriod && Array.isArray(row.testPeriod.bugs) ? row.testPeriod.bugs : []
      return owner ? bugs.filter(item => item.creator === owner) : []
    },

    activeBugPage (row) {
      const page = this.bugPageMap[row.requirementIdentifier] || 1
      return Math.min(Math.max(page, 1), this.activeBugTotalPages(row))
    },

    activeBugTotalPages (row) {
      return Math.max(1, Math.ceil(this.activeBugRows(row).length / this.bugPageSize))
    },

    pagedActiveBugRows (row) {
      const start = (this.activeBugPage(row) - 1) * this.bugPageSize
      return this.activeBugRows(row).slice(start, start + this.bugPageSize)
    },

    changeBugPage (row, page) {
      const safePage = Math.min(Math.max(page, 1), this.activeBugTotalPages(row))
      this.$set(this.bugPageMap, row.requirementIdentifier, safePage)
    },

    filterRequirementOption (input, option) {
      const keyword = String(input || '').toLowerCase()
      const optionData = option && option.data ? option.data : {}
      const attrs = optionData.attrs || {}
      const componentOptions = option && option.componentOptions ? option.componentOptions : {}
      const children = Array.isArray(componentOptions.children) ? componentOptions.children : []
      const childText = children.map(child => child && child.text ? child.text : '').join(' ')
      const label = String(attrs.label || attrs.title || childText || '').toLowerCase()
      return label.indexOf(keyword) > -1
    },

    isDetailExpanded (row, type) {
      return !!this.expandedMap[this.getExpandKey(row, type)]
    },

    getExpandKey (row, type) {
      return `${row.requirementIdentifier}-${type}`
    }
  }
}
</script>

<style scoped>
.health-page {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  height: calc(100vh - 64px);
  min-height: 0;
  overflow: hidden;
  padding: 24px;
  background:
    radial-gradient(circle at top left, rgba(24, 144, 255, 0.12), transparent 32%),
    linear-gradient(135deg, #f7fbff 0%, #f5f7fb 45%, #ffffff 100%);
}

.health-filter-card {
  flex: 0 0 auto;
  border-radius: 16px;
  box-shadow: 0 14px 34px rgba(28, 48, 78, 0.08);
}

.filter-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 16px;
}

.filter-item {
  min-width: 0;
}

.project-filter {
  flex: 0 0 280px;
}

.requirement-filter {
  flex: 0 0 660px;
  max-width: 660px;
}

.field-label {
  display: block;
  margin-bottom: 8px;
  color: #334155;
  font-weight: 700;
}

.filter-control {
  width: 100%;
}

.button-filter {
  display: flex;
  flex: 0 0 auto;
  gap: 10px;
  align-items: center;
}

.reload-btn,
.analysis-btn {
  height: 32px;
  font-weight: 700;
}

.health-result-card {
  flex: 1;
  min-height: 0;
  margin-top: 18px;
  overflow: hidden;
  border-radius: 16px;
  background: #ffffff;
  box-shadow: 0 14px 34px rgba(28, 48, 78, 0.08);
}

.result-table-wrap {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 16px;
  background: #fbfdff;
}

.health-table,
.detail-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  color: #344054;
  font-size: 13px;
}

.health-table {
  min-width: 1180px;
  table-layout: fixed;
}

.detail-table {
  min-width: 1180px;
}

.health-table th,
.detail-table th {
  padding: 12px 14px;
  color: #324860;
  font-weight: 800;
  text-align: left;
  white-space: nowrap;
  background: #f3f7fc;
}

.health-table td,
.detail-table td {
  padding: 12px 14px;
  border-top: 1px solid #edf2f8;
  line-height: 20px;
  text-align: left;
  vertical-align: middle;
  background: #fff;
}

.health-table th,
.health-table td {
  padding-right: 20px;
  padding-left: 20px;
}

.health-table > tbody > tr.summary-row > td:nth-child(4),
.health-table > tbody > tr.summary-row > td:nth-child(5),
.detail-table td:nth-child(4) {
  white-space: nowrap;
}

.id-cell {
  color: #344054;
  font-weight: 800;
  white-space: nowrap;
}

.name-cell {
  line-height: 1.6;
}

.name-cell a,
.name-cell span {
  display: inline-block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  vertical-align: middle;
  white-space: nowrap;
}

.name-cell a {
  color: #1677d2;
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.period-link {
  display: inline-block;
  padding: 0;
  color: #0f68b1;
  font-family: inherit;
  font-weight: 800;
  white-space: nowrap;
  cursor: pointer;
  border: 0;
  background: transparent;
}

.ratio-cell {
  color: #17345f;
  font-size: 16px;
  font-weight: 800;
  white-space: nowrap;
}

.health-tag {
  color: #10a163;
  font-weight: 900;
}

.detail-row > td {
  padding: 0;
  background: #eef6ff;
}

.detail-panel {
  position: relative;
  margin: 10px 0 14px;
  padding: 14px 0;
  overflow-x: auto;
  border: 1px solid #cfe0f3;
  border-radius: 14px;
  background: linear-gradient(180deg, rgba(232, 244, 255, 0.96) 0%, rgba(245, 250, 255, 0.98) 100%);
  box-shadow: 0 10px 24px rgba(31, 80, 128, 0.08);
}

.detail-panel::before {
  position: absolute;
  z-index: 2;
  top: 0;
  bottom: 0;
  left: 0;
  width: 6px;
  border-radius: 14px 0 0 14px;
  background: #1890ff;
  content: '';
}

.detail-title {
  padding: 0 20px;
  color: #17345f;
  font-weight: 900;
}

.detail-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin: 8px 0 12px;
  padding: 0 20px;
  color: #607089;
  font-size: 12px;
  font-weight: 700;
}

.detail-table {
  min-width: 1180px;
  overflow: hidden;
  table-layout: fixed;
  border: 1px solid #d8e8f8;
  border-radius: 12px;
}

.detail-table th,
.detail-table td {
  padding-right: 20px;
  padding-left: 20px;
}

.detail-table th {
  background: #e9f4ff;
}

.detail-table th,
.detail-table td {
  height: 44px;
  line-height: 20px;
  vertical-align: middle;
}

.bug-count-link {
  padding: 0;
  color: #0f68b1;
  font-family: inherit;
  font-weight: 900;
  cursor: pointer;
  border: 0;
  background: transparent;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.bug-list-panel {
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px dashed #bfd6ef;
}

.bug-name-cell {
  line-height: 1.6;
  white-space: normal;
}

.bug-name-cell a {
  color: #1677d2;
  font-weight: 800;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.empty-cell {
  color: #8b98aa !important;
  text-align: center !important;
}

.bug-pagination-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-width: 1180px;
  padding: 12px 20px;
  color: #607089;
  font-size: 12px;
  font-weight: 700;
  border-top: 1px solid #edf2f8;
  background: #ffffff;
}

.pagination-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

@media (max-width: 900px) {
  .health-page {
    padding: 16px;
  }

  .project-filter,
  .requirement-filter,
  .button-filter {
    flex: 0 0 100%;
    width: 100%;
  }

  .button-filter {
    justify-content: flex-start;
  }

  .bug-pagination-bar {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
