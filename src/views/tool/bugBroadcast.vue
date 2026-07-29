<template>
  <div class="bug-broadcast-page">
    <a-card :bordered="false" class="filter-card">
      <a-row :gutter="16" class="filter-row">
        <a-col :xs="24" class="project-filter-col">
          <label class="field-label">项目名称</label>
          <a-select
            class="project-select"
            show-search
            allow-clear
            placeholder="请选择项目"
            option-filter-prop="children"
            :value="selectedProjectId"
            :options="projectOptions"
            :loading="projectLoading"
            :dropdown-style="{ maxHeight: '260px', overflow: 'auto' }"
            @focus="fetchProjects"
            @change="handleProjectChange"
          />
        </a-col>
        <a-col :xs="24" class="date-filter-col">
          <label class="field-label">统计周期</label>
          <a-range-picker
            class="date-picker"
            :value="dateRange"
            format="YYYY.M.D"
            :allow-clear="false"
            :ranges="dateShortcutRanges"
            :get-calendar-container="getDatePickerContainer"
            @change="handleDateChange"
          />
        </a-col>
        <a-col :xs="24" class="button-filter-col">
          <a-button
            block
            type="primary"
            size="large"
            class="generate-btn"
            :loading="generating"
            :disabled="!selectedProjectId"
            @click="generateBroadcast"
          >
            <a-icon v-if="!generating" type="thunderbolt" />
            {{ generating ? '生成中...' : '生成播报' }}
          </a-button>
        </a-col>
      </a-row>
    </a-card>

    <a-row :gutter="24" class="content-row">
      <a-col :span="24" class="content-col">
        <a-card
          :bordered="false"
          class="report-card"
          :body-style="{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, padding: 0 }"
        >
          <div class="report-scroll">
            <div v-if="reportText" ref="reportPanel" class="report-panel">
              <div class="summary-panel all-summary-panel">
                <div class="summary-panel-header">
                  <h3>全量Bug统计</h3>
                  <span>{{ summaryPeriodText }}</span>
                </div>
                <div class="summary-metric-grid">
                  <div v-for="item in allBugSummaryItems" :key="item.key" class="summary-metric-item" :class="`metric-${item.tone}`">
                    <div class="summary-metric-label">
                      <span>{{ item.label }}</span>
                    </div>
                    <div class="summary-metric-value">
                      <strong>{{ item.count }}</strong>
                      <span>个</span>
                    </div>
                    <div class="summary-metric-priority">紧急/高优先级：{{ item.highPriorityCount }} 个</div>
                  </div>
                </div>
              </div>

              <div class="summary-panel online-summary-panel">
                <div class="summary-panel-header">
                  <h3>线上Bug统计</h3>
                  <span>{{ summaryPeriodText }}</span>
                </div>
                <div class="summary-metric-grid online-metric-grid">
                  <div v-for="item in onlineBugSummaryItems" :key="item.key" class="summary-metric-item" :class="`metric-${item.tone}`">
                    <div class="summary-metric-label">
                      <span>{{ item.label }}</span>
                    </div>
                    <div class="summary-metric-value">
                      <strong>{{ item.count }}</strong>
                      <span>个</span>
                    </div>
                    <div class="summary-metric-priority">紧急/高优先级：{{ item.highPriorityCount }} 个</div>
                  </div>
                </div>
              </div>

              <div ref="overviewPanel" class="overview-head">
                <div class="overview-list">
                  <div v-for="group in overviewGroups" :key="group.key" class="overview-group" :data-group-key="group.key">
                    <div class="overview-group-title">
                      <span>{{ group.title }}</span>
                    </div>
                    <div
                      v-for="item in group.items"
                      :key="item.key"
                      class="overview-item"
                      :class="{
                        'overview-sub-item': item.sub,
                        'overview-item-expanded': isItemBreakdownExpanded(group.key, item.key) || (item.detailKey && isOverviewDetailExpanded(item.detailKey))
                      }"
                    >
                      <div class="overview-metric">
                        <div class="overview-line" :class="{ 'overview-sub-line': item.sub }">
                          <span class="overview-name">{{ item.label }}</span>
                          <strong class="overview-count">{{ item.count }} 个</strong>
                          <a-button
                            v-if="canOpenBreakdownDetail(group)"
                            size="small"
                            type="primary"
                            ghost
                            class="overview-detail-btn"
                            @click="toggleOverviewItemBreakdown(group, item)"
                          >
                            {{ isOverviewItemBreakdownActive(group.key, item.key) ? '收起' : '明细' }}
                          </a-button>
                          <a-button
                            v-else-if="item.detailKey"
                            size="small"
                            type="primary"
                            ghost
                            class="overview-detail-btn"
                            @click="toggleOverviewDetail(item.detailKey)"
                          >
                            {{ isOverviewDetailExpanded(item.detailKey) ? '收起' : '明细' }}
                          </a-button>
                        </div>
                        <button
                          v-if="item.highPriorityCount !== undefined && canOpenBreakdownDetail(group)"
                          type="button"
                          class="overview-priority overview-priority-btn"
                          :class="{ active: isOverviewPriorityActive(group.key, item.key) }"
                          @click="toggleOverviewPriorityBreakdown(group, item)"
                        >
                          紧急/高优先级：{{ item.highPriorityCount }} 个
                        </button>
                        <span v-else-if="item.highPriorityCount !== undefined" class="overview-priority">紧急/高优先级：{{ item.highPriorityCount }} 个</span>
                      </div>
                      <div v-if="(item.groupStats && item.groupStats.length) || (item.moduleStats && item.moduleStats.length) || (item.childStats && item.childStats.length)" class="overview-detail">
                        <div v-if="item.childStats && item.childStats.length" class="overview-child-list">
                          <div v-for="child in item.childStats" :key="`${item.key}-${child.key}`" class="overview-child-card">
                            <div class="overview-child-line">
                              <span>{{ child.label }}</span>
                              <strong>{{ child.count }} 个</strong>
                            </div>
                            <div v-if="child.moduleStats && child.moduleStats.length" class="overview-tags module-tags child-tags">
                              <span class="owner-label">模块名称</span>
                              <div class="owner-list">
                                <button
                                  v-for="module in child.moduleStats"
                                  :key="`${item.key}-${child.key}-module-${module.name}`"
                                  type="button"
                                  class="owner-chip"
                                  :class="{ 'detail-chip': canOpenBreakdownDetail(group), active: isBreakdownDetailActive(group.key, item.key, child.key, 'module', module.name) }"
                                  :disabled="!canOpenBreakdownDetail(group)"
                                  @click="handleBreakdownTagClick(group, item, child, 'module', module.name)"
                                >
                                  {{ module.name }} <b>{{ module.count }}</b>
                                </button>
                              </div>
                            </div>
                            <div v-if="child.groupStats && child.groupStats.length" class="overview-tags owner-tags child-tags">
                              <span class="owner-label">{{ child.groupLabel }}</span>
                              <div class="owner-list">
                                <button
                                  v-for="groupItem in child.groupStats"
                                  :key="`${item.key}-${child.key}-${groupItem.name}`"
                                  type="button"
                                  class="owner-chip"
                                  :class="{ 'detail-chip': canOpenBreakdownDetail(group), active: isBreakdownDetailActive(group.key, item.key, child.key, 'user', groupItem.name) }"
                                  :disabled="!canOpenBreakdownDetail(group)"
                                  @click="handleBreakdownTagClick(group, item, child, 'user', groupItem.name)"
                                >
                                  {{ groupItem.name }} <b>{{ groupItem.count }}</b>
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                        <div v-if="item.moduleStats && item.moduleStats.length" class="overview-tags module-tags">
                          <span class="owner-label">模块名称</span>
                          <div class="owner-list">
                            <button
                              v-for="module in item.moduleStats"
                              :key="`${item.key}-module-${module.name}`"
                              type="button"
                              class="owner-chip"
                              :class="{ 'detail-chip': canOpenBreakdownDetail(group), active: isBreakdownDetailActive(group.key, item.key, '', 'module', module.name) }"
                              :disabled="!canOpenBreakdownDetail(group)"
                              @click="handleBreakdownTagClick(group, item, null, 'module', module.name)"
                            >
                              {{ module.name }} <b>{{ module.count }}</b>
                            </button>
                          </div>
                        </div>
                        <div v-if="item.groupStats && item.groupStats.length" class="overview-tags owner-tags">
                          <span class="owner-label">{{ item.groupLabel }}</span>
                          <div class="owner-list">
                            <button
                              v-for="groupItem in item.groupStats"
                              :key="`${item.key}-${groupItem.name}`"
                              type="button"
                              class="owner-chip"
                              :class="{ 'detail-chip': canOpenBreakdownDetail(group), active: isBreakdownDetailActive(group.key, item.key, '', 'user', groupItem.name) }"
                              :disabled="!canOpenBreakdownDetail(group)"
                              @click="handleBreakdownTagClick(group, item, null, 'user', groupItem.name)"
                            >
                              {{ groupItem.name }} <b>{{ groupItem.count }}</b>
                            </button>
                          </div>
                        </div>
                      </div>
                      <div v-if="isItemBreakdownExpanded(group.key, item.key)" class="overview-inline-detail breakdown-inline-detail">
                        <div class="breakdown-detail-head">
                          <strong>{{ activeBreakdownTitle }}</strong>
                        </div>
                        <div class="breakdown-table-wrap">
                          <table v-if="isActiveBreakdownOverdue" class="broadcast-table detail-table breakdown-table overdue-breakdown-table">
                            <thead>
                              <tr>
                                <th>模块名称</th>
                                <th>Bug ID</th>
                                <th>Bug标题</th>
                                <th>停留天数</th>
                                <th>负责人</th>
                                <th>验证人</th>
                              </tr>
                            </thead>
                            <tbody>
                              <tr v-for="row in activeBreakdownPagedRows" :key="`breakdown-overdue-${row.id}`">
                                <td>{{ row.labels }}</td>
                                <td class="id-cell">{{ row.bugId }}</td>
                                <td class="subject-cell">
                                  <a class="bug-title-link" :href="row.url" target="_blank" rel="noopener noreferrer">{{ row.subject }}</a>
                                </td>
                                <td class="count-cell">{{ row.stayDays }}</td>
                                <td>{{ row.assignee }}</td>
                                <td>{{ row.verifier }}</td>
                              </tr>
                              <tr v-if="!activeBreakdownRows.length">
                                <td colspan="6" class="empty-cell">暂无数据</td>
                              </tr>
                            </tbody>
                          </table>
                          <table v-else class="broadcast-table detail-table breakdown-table">
                            <thead>
                              <tr>
                                <th>模块名称</th>
                                <th>Bug ID</th>
                                <th>Bug标题</th>
                                <th>Bug状态</th>
                                <th>优先级</th>
                                <th>创建时间</th>
                                <th>负责人</th>
                                <th>验证人</th>
                              </tr>
                            </thead>
                            <tbody>
                              <tr v-for="row in activeBreakdownPagedRows" :key="`breakdown-${row.id}`">
                                <td>{{ row.labels }}</td>
                                <td class="id-cell">{{ row.bugId }}</td>
                                <td class="subject-cell">
                                  <a class="bug-title-link" :href="row.url" target="_blank" rel="noopener noreferrer">{{ row.subject }}</a>
                                </td>
                                <td>{{ row.status }}</td>
                                <td>{{ row.priority }}</td>
                                <td>{{ row.createdAt }}</td>
                                <td>{{ row.assignee }}</td>
                                <td>{{ row.verifier }}</td>
                              </tr>
                              <tr v-if="!activeBreakdownRows.length">
                                <td colspan="8" class="empty-cell">暂无数据</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                        <div class="detail-pagination breakdown-pagination">
                          <span class="pagination-total">共 {{ activeBreakdownRows.length }} 条，每页 {{ pageSize }} 条</span>
                          <div class="pagination-actions">
                            <a-button
                              size="small"
                              :disabled="getBreakdownPage() <= 1"
                              @click="handleBreakdownPageChange(getBreakdownPage() - 1)"
                            >
                              上一页
                            </a-button>
                            <span class="pagination-page">{{ getBreakdownPage() }} / {{ getBreakdownTotalPages() }}</span>
                            <a-button
                              size="small"
                              :disabled="getBreakdownPage() >= getBreakdownTotalPages()"
                              @click="handleBreakdownPageChange(getBreakdownPage() + 1)"
                            >
                              下一页
                            </a-button>
                          </div>
                        </div>
                      </div>
                      <div v-if="item.detailKey && isOverviewDetailExpanded(item.detailKey)" class="overview-inline-detail">
                        <table class="broadcast-table detail-table">
                          <thead>
                            <tr>
                              <th>模块名称</th>
                              <th>Bug ID</th>
                              <th>Bug标题</th>
                              <th>停留天数</th>
                              <th>负责人</th>
                              <th>验证人</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr v-for="row in getPagedRows(getOverdueSection(item.detailKey))" :key="`${item.detailKey}-${row.id}`">
                              <td>{{ row.labels }}</td>
                              <td class="id-cell">{{ row.bugId }}</td>
                              <td class="subject-cell">
                                <a class="bug-title-link" :href="row.url" target="_blank" rel="noopener noreferrer">{{ row.subject }}</a>
                              </td>
                              <td class="count-cell">{{ row.stayDays }}</td>
                              <td>{{ row.assignee }}</td>
                              <td>{{ row.verifier }}</td>
                            </tr>
                            <tr v-if="!getOverdueSection(item.detailKey).rows.length">
                              <td colspan="6" class="empty-cell">暂无数据</td>
                            </tr>
                          </tbody>
                        </table>
                        <div class="detail-pagination">
                          <span class="pagination-total">共 {{ getOverdueSection(item.detailKey).total }} 条，每页 {{ pageSize }} 条</span>
                          <div class="pagination-actions">
                            <a-button
                              size="small"
                              :disabled="getSectionPage(item.detailKey) <= 1"
                              @click="handleSectionPageChange(item.detailKey, getSectionPage(item.detailKey) - 1)"
                            >
                              上一页
                            </a-button>
                            <span class="pagination-page">{{ getSectionPage(item.detailKey) }} / {{ getSectionTotalPages(getOverdueSection(item.detailKey)) }}</span>
                            <a-button
                              size="small"
                              :disabled="getSectionPage(item.detailKey) >= getSectionTotalPages(getOverdueSection(item.detailKey))"
                              @click="handleSectionPageChange(item.detailKey, getSectionPage(item.detailKey) + 1)"
                            >
                              下一页
                            </a-button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div ref="trendPanel" class="trend-panel dashboard-trend">
                <div class="report-section-header">
                  <h3>Bug趋势</h3>
                </div>

                <div class="trend-content">
                  <div class="trend-toolbar">
                    <div class="trend-summary">
                      <div class="trend-stat created">
                        <span class="trend-stat-label">新增</span>
                        <strong>{{ trendTotals.created }}</strong>
                        <span>个</span>
                      </div>
                      <div class="trend-stat fixed">
                        <span class="trend-stat-label">已修复</span>
                        <strong>{{ trendTotals.fixed }}</strong>
                        <span>个</span>
                      </div>
                      <div class="trend-stat legacy">
                        <span class="trend-stat-label">待修复总Bug</span>
                        <strong>{{ trendTotals.legacy }}</strong>
                        <span>个</span>
                      </div>
                    </div>
                    <div class="chart-legend">
                      <span><i class="legend-dot red" />新增</span>
                      <span><i class="legend-dot green" />已修复</span>
                      <span><i class="legend-line blue" />待修复总Bug</span>
                    </div>
                  </div>
                  <div class="chart-wrap" @mouseleave="hideTrendTooltip">
                    <svg :viewBox="`0 0 ${chartWidth} ${chartHeight}`" preserveAspectRatio="none">
                      <g class="grid-lines">
                        <line
                          v-for="tick in yAxisTicks"
                          :key="tick.value"
                          x1="54"
                          :y1="tick.y"
                          :x2="chartWidth - 24"
                          :y2="tick.y"
                        />
                      </g>
                      <g class="axis-texts">
                        <text
                          v-for="tick in yAxisTicks"
                          :key="`label-${tick.value}`"
                          x="44"
                          :y="tick.y + 4"
                        >{{ tick.value }}</text>
                      </g>
                      <line class="base-axis" x1="54" :y1="chartBaseY" :x2="chartWidth - 24" :y2="chartBaseY" />
                      <path class="area-path" :d="legacyAreaPath" />
                      <polyline class="legacy-line" :points="legacyLinePoints" />
                      <g v-for="point in chartPoints" :key="point.date">
                        <rect
                          class="created-bar"
                          :x="point.x - point.barWidth - 1"
                          :y="point.createdY"
                          :width="point.barWidth"
                          :height="point.createdHeight"
                          rx="1.5"
                        />
                        <rect
                          class="fixed-bar"
                          :x="point.x + 1"
                          :y="point.fixedY"
                          :width="point.barWidth"
                          :height="point.fixedHeight"
                          rx="1.5"
                        />
                        <circle class="legacy-dot" :cx="point.x" :cy="point.legacyY" r="3" />
                        <text v-if="point.showLabel" class="axis-label" :x="point.x" :y="chartHeight - 12">{{ point.label }}</text>
                        <rect
                          class="hover-zone"
                          :x="point.hoverX"
                          y="20"
                          :width="point.hoverWidth"
                          :height="chartHeight - 40"
                          @mouseenter="showTrendTooltip(point)"
                          @mousemove="showTrendTooltip(point)"
                        />
                      </g>
                    </svg>
                    <div v-if="activeTrendPoint" class="trend-tooltip" :style="trendTooltipStyle">
                      <div class="tooltip-date">{{ activeTrendPoint.label }}</div>
                      <div><i class="legend-dot red" />新增：{{ activeTrendPoint.created }}</div>
                      <div><i class="legend-dot green" />修复：{{ activeTrendPoint.fixed }}</div>
                      <div><i class="legend-dot blue" />待修复总Bug：{{ activeTrendPoint.legacy }}</div>
                    </div>
                  </div>
                </div>
              </div>

            </div>
            <div v-else class="broadcast-empty">
              <a-icon type="file-text" class="broadcast-empty-icon" />
              <span>选择项目并点击生成播报后展示内容</span>
            </div>
          </div>
        </a-card>
      </a-col>
    </a-row>
  </div>
</template>

<script>
import moment from 'moment'
import { postAction } from '@/api/manage'

const ORGANIZATION_ID = '64bde4dca0c93ee744686327'
const API_BASE_URL = `${window.location.protocol}//${window.location.hostname}:8080/qaPlatform/aliyun`
const YUNXIAO_TOKEN = 'pt-xKIboN2cltp2ICeM34Ct9bZZ_677a328a-167e-46fd-b90f-c590a30b3d28'
const PENDING_STATUS_IDS = ['28', '30', '100010']
const UNVERIFIED_STATUS_IDS = ['29', '31', '626216', 'a3b8a981c6846aaba83c05fb']
const CLOSED_STATUS_IDS = ['100085']
const OXI_ENVIRONMENT_FIELD_ID = '343800234986603657da5a1816'
const YUNXIAO_BUG_VIEW_IDENTIFIER = '9c80c31a7c3936613ec33dac25'

export default {
  name: 'BugBroadcast',
  data () {
    const today = moment()
    return {
      projectLoading: false,
      generating: false,
      projects: [],
      selectedProjectId: undefined,
      selectedProjectName: '',
      selectedProjectSpaceId: undefined,
      dateRange: [today, today],
      reportDateRange: null,
      dateShortcutRanges: {
        '今天': [moment(), moment()],
        '昨天': [moment().subtract(1, 'days'), moment().subtract(1, 'days')],
        '最近7天': [moment().subtract(6, 'days'), moment()],
        '最近14天': [moment().subtract(13, 'days'), moment()]
      },
      reportText: '',
      chartWidth: 720,
      chartHeight: 230,
      bugGroups: {
        allBugs: [],
        created: [],
        repaired: [],
        fixed: [],
        closed: [],
        pending: [],
        nonOxiFixed: [],
        unresolvedOverdue: [],
        unverifiedOverdue: [],
        oxiPending: [],
        oxiFixed: [],
        oxiUnresolvedOverdue: [],
        oxiUnverifiedOverdue: []
      },
      trendData: [],
      detailPageMap: {},
      expandedDetailMap: {},
      activeBreakdownDetail: null,
      breakdownPage: 1,
      pageSize: 10,
      activeTrendPoint: null
    }
  },

  computed: {
    formattedDateRange () {
      return this.formatDateRange(this.getReportDateRange())
    },

    projectOptions () {
      return this.projects.map(project => ({
        key: project.id,
        value: project.id,
        label: project.name
      }))
    },

    overviewSections () {
      return [
        this.buildOverviewSection('created', '新增Bug', this.bugGroups.created),
        this.buildOverviewSection('repaired', '修复Bug', this.bugGroups.repaired),
        this.buildOverviewSection('closed', '关闭Bug', this.bugGroups.closed),
        this.buildOverviewSection('fixed', '待验证Bug', this.bugGroups.fixed),
        this.buildOverviewSection('pending', '待修复Bug', this.bugGroups.pending)
      ]
    },

    overviewGroups () {
      return [
        {
          key: 'nonOxi',
          title: '全量Bug分布情况',
          items: [
            { key: 'created', label: '新增Bug', count: this.bugGroups.created.length, highPriorityCount: this.countHighPriority(this.bugGroups.created), groupLabel: '负责人', groupStats: this.groupByUser(this.bugGroups.created, 'assignedTo'), moduleStats: this.groupByLabelCount(this.bugGroups.created) },
            {
              key: 'repaired',
              label: '已修复Bug',
              count: this.bugGroups.repaired.length,
              highPriorityCount: this.countHighPriority(this.bugGroups.repaired),
              childStats: [
                { key: 'fixed', label: '待验证', count: this.bugGroups.fixed.length, groupLabel: '验证人', groupStats: this.groupByUser(this.bugGroups.fixed, 'verifier'), moduleStats: this.groupByLabelCount(this.bugGroups.fixed) },
                { key: 'closed', label: '已关闭', count: this.bugGroups.closed.length, groupLabel: '验证人', groupStats: this.groupByUser(this.bugGroups.closed, 'verifier'), moduleStats: this.groupByLabelCount(this.bugGroups.closed) }
              ]
            },
            { key: 'pending', label: '待修复Bug', count: this.bugGroups.pending.length, highPriorityCount: this.countHighPriority(this.bugGroups.pending), groupLabel: '负责人', groupStats: this.groupByUser(this.bugGroups.pending, 'assignedTo'), moduleStats: this.groupByLabelCount(this.bugGroups.pending) },
            { key: 'nonOxiFixed', label: '待验证Bug', count: this.bugGroups.nonOxiFixed.length, highPriorityCount: this.countHighPriority(this.bugGroups.nonOxiFixed), groupLabel: '验证人', groupStats: this.groupByUser(this.bugGroups.nonOxiFixed, 'verifier'), moduleStats: this.groupByLabelCount(this.bugGroups.nonOxiFixed) },
            { key: 'unresolvedOverdue', label: '超过3天未解决的Bug', count: this.bugGroups.unresolvedOverdue.length, highPriorityCount: this.countHighPriority(this.bugGroups.unresolvedOverdue), detailKey: 'unresolved', groupLabel: '负责人', groupStats: this.groupByUser(this.bugGroups.unresolvedOverdue, 'assignedTo'), moduleStats: this.groupByLabelCount(this.bugGroups.unresolvedOverdue) },
            { key: 'unverifiedOverdue', label: '超过3天未验证的Bug', count: this.bugGroups.unverifiedOverdue.length, highPriorityCount: this.countHighPriority(this.bugGroups.unverifiedOverdue), detailKey: 'unverified', groupLabel: '验证人', groupStats: this.groupByUser(this.bugGroups.unverifiedOverdue, 'verifier'), moduleStats: this.groupByLabelCount(this.bugGroups.unverifiedOverdue) }
          ]
        },
        {
          key: 'oxi',
          title: '线上Bug分布情况',
          items: [
            { key: 'oxiPending', label: '待修复Bug', count: this.bugGroups.oxiPending.length, highPriorityCount: this.countHighPriority(this.bugGroups.oxiPending), groupLabel: '负责人', groupStats: this.groupByUser(this.bugGroups.oxiPending, 'assignedTo'), moduleStats: this.groupByLabelCount(this.bugGroups.oxiPending) },
            { key: 'oxiFixed', label: '待验证Bug', count: this.bugGroups.oxiFixed.length, highPriorityCount: this.countHighPriority(this.bugGroups.oxiFixed), groupLabel: '负责人', groupStats: this.groupByUser(this.bugGroups.oxiFixed, 'assignedTo'), moduleStats: this.groupByLabelCount(this.bugGroups.oxiFixed) },
            { key: 'oxiUnresolvedOverdue', label: '超过3天未解决的Bug', count: this.bugGroups.oxiUnresolvedOverdue.length, highPriorityCount: this.countHighPriority(this.bugGroups.oxiUnresolvedOverdue), detailKey: 'oxiUnresolved', groupLabel: '负责人', groupStats: this.groupByUser(this.bugGroups.oxiUnresolvedOverdue, 'assignedTo'), moduleStats: this.groupByLabelCount(this.bugGroups.oxiUnresolvedOverdue) },
            { key: 'oxiUnverifiedOverdue', label: '超过3天未验证的Bug', count: this.bugGroups.oxiUnverifiedOverdue.length, highPriorityCount: this.countHighPriority(this.bugGroups.oxiUnverifiedOverdue), detailKey: 'oxiUnverified', groupLabel: '验证人', groupStats: this.groupByUser(this.bugGroups.oxiUnverifiedOverdue, 'verifier'), moduleStats: this.groupByLabelCount(this.bugGroups.oxiUnverifiedOverdue) }
          ]
        }
      ]
    },

    summaryPeriodText () {
      const dateRange = this.getReportDateRange()
      const start = dateRange[0].format('M月D日')
      const end = dateRange[1].format('M月D日')
      return dateRange[0].isSame(dateRange[1], 'day') ? `统计周期：${start}` : `统计周期：${start} - ${end}`
    },

    allBugSummaryItems () {
      return [
        this.buildSummaryMetric('created', '新增Bug', this.bugGroups.created, 'red'),
        this.buildSummaryMetric('repaired', '已修复Bug', this.bugGroups.repaired, 'green'),
        this.buildSummaryMetric('pending', '待修复Bug', this.bugGroups.pending, 'blue'),
        this.buildSummaryMetric('nonOxiFixed', '待验证Bug', this.bugGroups.nonOxiFixed, 'purple'),
        this.buildSummaryMetric('unresolvedOverdue', '超过3天未解决Bug', this.bugGroups.unresolvedOverdue, 'orange'),
        this.buildSummaryMetric('unverifiedOverdue', '超过3天未验证Bug', this.bugGroups.unverifiedOverdue, 'rose')
      ]
    },

    onlineBugSummaryItems () {
      return [
        this.buildSummaryMetric('oxiPending', '待修复Bug', this.bugGroups.oxiPending, 'blue'),
        this.buildSummaryMetric('oxiFixed', '待验证Bug', this.bugGroups.oxiFixed, 'purple'),
        this.buildSummaryMetric('oxiUnresolvedOverdue', '超过3天未解决Bug', this.bugGroups.oxiUnresolvedOverdue, 'orange'),
        this.buildSummaryMetric('oxiUnverifiedOverdue', '超过3天未验证Bug', this.bugGroups.oxiUnverifiedOverdue, 'rose')
      ]
    },

    overdueSections () {
      return [
        {
          key: 'unresolved',
          title: '超过3天未解决Bug',
          total: this.bugGroups.unresolvedOverdue.length,
          groupLabel: '负责人',
          groupStats: this.groupByUser(this.bugGroups.unresolvedOverdue, 'assignedTo'),
          rows: this.buildDetailRows(this.bugGroups.unresolvedOverdue, '__pendingEnterTime')
        },
        {
          key: 'unverified',
          title: '超过3天未验证Bug',
          total: this.bugGroups.unverifiedOverdue.length,
          groupLabel: '验证人',
          groupStats: this.groupByUser(this.bugGroups.unverifiedOverdue, 'verifier'),
          rows: this.buildDetailRows(this.bugGroups.unverifiedOverdue, '__unverifiedEnterTime')
        },
        {
          key: 'oxiUnresolved',
          title: '超过3天未解决Bug',
          total: this.bugGroups.oxiUnresolvedOverdue.length,
          groupLabel: '负责人',
          groupStats: this.groupByUser(this.bugGroups.oxiUnresolvedOverdue, 'assignedTo'),
          rows: this.buildDetailRows(this.bugGroups.oxiUnresolvedOverdue, '__pendingEnterTime')
        },
        {
          key: 'oxiUnverified',
          title: '超过3天未验证Bug',
          total: this.bugGroups.oxiUnverifiedOverdue.length,
          groupLabel: '验证人',
          groupStats: this.groupByUser(this.bugGroups.oxiUnverifiedOverdue, 'verifier'),
          rows: this.buildDetailRows(this.bugGroups.oxiUnverifiedOverdue, '__unverifiedEnterTime')
        }
      ]
    },

    activeBreakdownRows () {
      return this.getBreakdownDetailRows()
    },

    activeBreakdownPagedRows () {
      return this.getPagedBreakdownRows()
    },

    isActiveBreakdownOverdue () {
      const detail = this.activeBreakdownDetail
      return !!detail && detail.type !== 'priority' && this.isOverdueSourceKey(detail.sourceKey)
    },

    activeBreakdownTitle () {
      return this.getBreakdownDetailTitle()
    },

    overdueTotal () {
      return this.bugGroups.unresolvedOverdue.length + this.bugGroups.unverifiedOverdue.length
    },

    trendTotals () {
      return this.trendData.reduce((total, item) => {
        total.created += item.created
        total.fixed += item.fixed
        total.legacy = item.legacy
        return total
      }, { created: 0, fixed: 0, legacy: 0 })
    },

    chartTopY () {
      return 28
    },

    chartBaseY () {
      return 152
    },

    chartBottomY () {
      return 186
    },

    maxChartValue () {
      const values = this.trendData.reduce((list, item) => list.concat([item.created, item.fixed, item.legacy]), [])
      const maxValue = Math.max(10, ...values)
      return Math.ceil(maxValue / 10) * 10
    },

    yAxisTicks () {
      const step = Math.max(1, Math.ceil(this.maxChartValue / 5))
      return [5, 4, 3, 2, 1, 0].map(index => {
        const value = index === 0 ? 0 : step * index
        return {
          value,
          y: this.scaleLine(value)
        }
      })
    },

    xLabelStep () {
      const count = this.trendData.length
      if (count <= 10) {
        return 1
      }
      return Math.ceil(count / 6)
    },

    trendTooltipStyle () {
      if (!this.activeTrendPoint) {
        return {}
      }
      const leftPercent = (this.activeTrendPoint.x / this.chartWidth) * 100
      return {
        left: `calc(${leftPercent}% - 66px)`
      }
    },

    chartPoints () {
      if (!this.trendData.length) {
        return []
      }
      const left = 68
      const right = this.chartWidth - 30
      const step = this.trendData.length === 1 ? 0 : (right - left) / (this.trendData.length - 1)
      const barWidth = this.trendData.length > 20 ? 5 : 8
      return this.trendData.map((item, index) => {
        const x = left + step * index
        const createdHeight = this.scaleBar(item.created, 'up')
        const fixedHeight = this.scaleBar(item.fixed, 'down')
        return {
          ...item,
          x,
          barWidth,
          label: moment(item.date).format('M-D'),
          showLabel: index === 0 || index === this.trendData.length - 1 || index % this.xLabelStep === 0,
          legacyY: this.scaleLine(item.legacy),
          createdY: this.chartBaseY - createdHeight,
          createdHeight,
          fixedY: this.chartBaseY + 1,
          fixedHeight,
          hoverX: Math.max(54, x - step / 2),
          hoverWidth: this.trendData.length === 1 ? right - left : Math.max(10, step)
        }
      })
    },

    legacyLinePoints () {
      return this.chartPoints.map(point => `${point.x},${point.legacyY}`).join(' ')
    },

    legacyAreaPath () {
      if (!this.chartPoints.length) {
        return ''
      }
      const baseY = this.chartBaseY
      const first = this.chartPoints[0]
      const last = this.chartPoints[this.chartPoints.length - 1]
      return `M ${first.x} ${baseY} L ${this.legacyLinePoints} L ${last.x} ${baseY} Z`
    }
  },

  mounted () {
    document.body.classList.add('bug-broadcast-page-active')
    this.fetchProjects()
  },

  beforeDestroy () {
    document.body.classList.remove('bug-broadcast-page-active')
  },

  methods: {
    getYunxiaoToken () {
      return localStorage.getItem('yunxiaoToken') || localStorage.getItem('YUNXIAO_TOKEN') || YUNXIAO_TOKEN
    },

    getDatePickerContainer () {
      return document.body
    },

    async fetchProjects () {
      if (this.projectLoading || this.projects.length) {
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

    handleExportMenuClick ({ key }) {
      this.exportReportImage(key)
    },

    async exportReportImage (type) {
      if (!this.reportText || !this.$refs.reportPanel) {
        this.$message.warning('暂无可导出的播报内容')
        return
      }
      try {
        const dataUrl = await this.createReportImage(type)
        const link = document.createElement('a')
        link.href = dataUrl
        const suffixMap = {
          oxiOverview: '线上Bug分布情况',
          nonOxiOverview: '全量Bug分布情况',
          trend: 'Bug趋势图',
          overview: '概览',
          detail: '明细'
        }
        const suffix = suffixMap[type] || '播报'
        const reportDateRange = this.getReportDateRange()
        link.download = `云效Bug情况播报_${suffix}_${reportDateRange[0].format('YYYYMMDD')}_${reportDateRange[1].format('YYYYMMDD')}.png`
        link.click()
        this.$message.success('图片导出成功')
      } catch (error) {
        this.$message.error('图片导出失败')
      }
    },

    createReportImage (type) {
      return new Promise((resolve, reject) => {
        const source = this.createExportSource(type)
        const sandbox = document.createElement('div')
        sandbox.style.position = 'fixed'
        sandbox.style.left = '-10000px'
        sandbox.style.top = '0'
        sandbox.style.zIndex = '-1'
        sandbox.style.background = '#fbfdff'
        sandbox.appendChild(source)
        document.body.appendChild(sandbox)

        this.$nextTick(() => {
          window.requestAnimationFrame(() => {
            const targetWidthMap = {
              oxiOverview: 1440,
              nonOxiOverview: 1440,
              overview: 1440,
              trend: 1440,
              detail: 1440
            }
            const targetWidth = targetWidthMap[type] || 1180
            source.style.width = `${targetWidth}px`
            source.classList.add(`export-${type}`)
            const tableWidths = Array.from(source.querySelectorAll('table')).map(table => Math.min(table.scrollWidth, targetWidth))
            const rect = source.getBoundingClientRect()
            const exportPadding = type === 'trend' ? 96 : 120
            const minHeight = type === 'trend' ? 620 : 360
            const width = Math.ceil(Math.max(rect.width, ...tableWidths, targetWidth) + exportPadding)
            const height = Math.ceil(Math.max(source.scrollHeight, rect.height, minHeight) + exportPadding)
            source.style.minHeight = `${height - exportPadding}px`
            source.style.background = '#fbfdff'
            const html = `
              <style>${this.getExportStyles()}</style>
              <div xmlns="http://www.w3.org/1999/xhtml" class="export-root">${source.outerHTML}</div>`
            const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%">${html}</foreignObject></svg>`
            const image = new Image()
            image.onload = () => {
              const canvas = document.createElement('canvas')
              canvas.width = width * 2
              canvas.height = height * 2
              const ctx = canvas.getContext('2d')
              ctx.fillStyle = '#fbfdff'
              ctx.fillRect(0, 0, canvas.width, canvas.height)
              ctx.scale(2, 2)
              ctx.drawImage(image, 0, 0)
              document.body.removeChild(sandbox)
              resolve(canvas.toDataURL('image/png'))
            }
            image.onerror = error => {
              document.body.removeChild(sandbox)
              reject(error)
            }
            image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
          })
        })
      })
    },

    createExportSource (type) {
      const wrapper = document.createElement('div')
      if (type === 'detail') {
        Array.from(this.$refs.reportPanel.querySelectorAll('.report-section')).forEach(node => wrapper.appendChild(node.cloneNode(true)))
      } else if (type === 'trend') {
        const trendPanel = this.$refs.trendPanel.cloneNode(true)
        this.prepareExportTrendPanel(trendPanel)
        wrapper.appendChild(trendPanel)
      } else if (type === 'oxiOverview' || type === 'nonOxiOverview') {
        const groupKey = type === 'oxiOverview' ? 'oxi' : 'nonOxi'
        const overviewGroup = this.$refs.overviewPanel.querySelector(`[data-group-key="${groupKey}"]`)
        if (overviewGroup) {
          wrapper.appendChild(overviewGroup.cloneNode(true))
        }
      } else if (type === 'overview') {
        wrapper.appendChild(this.$refs.overviewPanel.cloneNode(true))
      }
      return wrapper
    },

    prepareExportTrendPanel (trendPanel) {
      const svg = trendPanel.querySelector('svg')
      if (!svg) {
        return
      }
      svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
      svg.setAttribute('width', '1280')
      svg.setAttribute('height', '320')
      svg.setAttribute('preserveAspectRatio', 'none')
      svg.style.width = '100%'
      svg.style.height = '320px'
      svg.querySelectorAll('.grid-lines line').forEach(item => item.setAttribute('style', 'stroke:#eef2f7;stroke-width:1'))
      svg.querySelectorAll('.axis-texts text').forEach(item => item.setAttribute('style', 'fill:#7b8797;font-size:12px;text-anchor:end'))
      svg.querySelectorAll('.base-axis').forEach(item => item.setAttribute('style', 'stroke:#d8dee8;stroke-width:1.4'))
      svg.querySelectorAll('.area-path').forEach(item => item.setAttribute('style', 'fill:rgba(107,184,255,.14)'))
      svg.querySelectorAll('.legacy-line').forEach(item => item.setAttribute('style', 'fill:none;stroke:#6bb8ff;stroke-linecap:round;stroke-linejoin:round;stroke-width:3'))
      svg.querySelectorAll('.legacy-dot').forEach(item => item.setAttribute('style', 'fill:#fff;stroke:#6bb8ff;stroke-width:2'))
      svg.querySelectorAll('.created-bar').forEach(item => item.setAttribute('style', 'fill:#f05a4f'))
      svg.querySelectorAll('.fixed-bar').forEach(item => item.setAttribute('style', 'fill:#23b26d'))
      svg.querySelectorAll('.hover-zone').forEach(item => item.setAttribute('style', 'fill:transparent'))
      svg.querySelectorAll('.axis-label').forEach(item => item.setAttribute('style', 'fill:#475569;font-size:12px;font-weight:700;text-anchor:middle'))
    },

    getExportStyles () {
      return `
        *{box-sizing:border-box}body{margin:0}.export-root{padding:24px;background:#fbfdff;color:#223047;font-family:Arial,'Microsoft YaHei',sans-serif}.export-title{margin:0 0 18px;color:#182235;font-size:22px;font-weight:800}.trend-panel{margin-bottom:18px;overflow:hidden;border:1px solid #e4ebf5;border-radius:16px;background:#fff;box-shadow:0 8px 20px rgba(39,65,96,.04)}.trend-content{padding:16px 20px 28px}.section-title{display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:12px}.section-title h2{margin:0;color:#182235;font-size:20px;font-weight:700}.trend-summary{display:flex;gap:18px;margin-bottom:10px;color:#667085;font-size:13px}.chart-legend{display:flex;flex-wrap:nowrap;justify-content:flex-end;gap:14px;margin-bottom:8px;color:#445166;font-size:12px;white-space:nowrap}.legend-dot,.legend-line{display:inline-block;margin-right:5px;vertical-align:middle}.legend-dot{width:8px;height:8px;border-radius:2px}.legend-line{width:16px;height:3px;border-radius:999px}.red{background:#f05a4f}.green{background:#23b26d}.blue{background:#6bb8ff}.chart-wrap{position:relative;height:380px;padding:12px 16px 28px;border:1px solid #edf2f8;border-radius:16px;background:#fff}.chart-wrap svg{width:100%;height:320px;display:block;overflow:visible}.grid-lines line{stroke:#eef2f7;stroke-width:1}.axis-texts text{fill:#7b8797;font-size:12px;text-anchor:end}.base-axis{stroke:#d8dee8;stroke-width:1.4}.area-path{fill:rgba(107,184,255,.14)}.legacy-line{fill:none;stroke:#6bb8ff;stroke-linecap:round;stroke-linejoin:round;stroke-width:3}.legacy-dot{fill:#fff;stroke:#6bb8ff;stroke-width:2}.created-bar{fill:#f05a4f}.fixed-bar{fill:#23b26d}.hover-zone{fill:transparent}.axis-label{fill:#475569;font-size:12px;font-weight:700;text-anchor:middle}.trend-tooltip{display:none}.report-head{display:block;margin-bottom:18px;overflow:hidden;border:1px solid #dce8f7;border-radius:16px;background:linear-gradient(135deg,#f5faff 0%,#edf7ff 100%)}.report-section-header{padding:12px 18px;border-bottom:1px solid #e2edf9;background:linear-gradient(135deg,#eaf4ff 0%,#f5faff 100%)}.report-section-header h3{margin:0;color:#17345f;font-size:18px;font-weight:800}.report-head h3{margin:0;color:#17345f;font-size:19px;font-weight:800}.overview-list{padding:0;color:#20304a;font-size:14px}.overview-group{overflow:hidden;margin-bottom:18px;border:1px solid #e4ebf5;border-radius:16px;background:#fff;box-shadow:0 8px 20px rgba(39,65,96,.04)}.overview-group+.overview-group{margin-top:0}.overview-group-title{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 18px;color:#17345f;font-size:18px;font-weight:800;border-bottom:1px solid #e2edf9;background:linear-gradient(135deg,#eaf4ff 0%,#f5faff 100%)}.overview-title-tip{flex:0 0 auto;color:#607089;font-size:13px;font-style:normal;font-weight:700}.overview-item{display:grid;grid-template-columns:minmax(220px,280px) minmax(0,1fr);gap:12px 18px;align-items:flex-start;margin:12px 16px;padding:14px 16px;border:1px solid rgba(213,225,241,.88);border-radius:14px;background:linear-gradient(135deg,#fff 0%,#f9fcff 100%);box-shadow:0 8px 20px rgba(39,65,96,.04)}.overview-metric{min-width:0}.overview-line{display:flex;gap:6px;align-items:baseline;color:#20304a;font-weight:700}.overview-name{flex:0 0 auto;white-space:nowrap;text-align:left}.overview-name::after{content:'：'}.overview-count{color:#0f68b1;font-size:20px;font-weight:800;letter-spacing:.2px}.overview-priority{display:inline-flex;align-items:center;width:fit-content;margin-top:8px;padding:3px 10px;color:#fa8c16;font-size:12px;font-weight:700;line-height:1.6;border:1px solid rgba(250,140,22,.22);border-radius:999px;background:rgba(255,241,230,.92)}.report-head .overview-priority{color:#fa8c16}.overview-sub-item{margin-left:42px;background:linear-gradient(135deg,#fbfdff 0%,#f7faff 100%);box-shadow:none}.overview-sub-line{color:#7a8798;font-size:13px;font-weight:600;line-height:1.8}.overview-sub-line .overview-name{flex-basis:auto;color:#7a8798;font-weight:600;text-align:left}.overview-sub-line .overview-count{color:#6b7a90;font-size:15px}.overview-sub-line .overview-priority{color:#a65f2b;font-size:12px;font-weight:600;background:rgba(255,247,230,.86)}.overview-detail{display:flex;flex-direction:column;gap:8px;min-width:0}.overview-inline-detail{grid-column:1/-1;overflow:visible;margin-top:4px;border:1px solid #dce8f7;border-radius:14px;background:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.8)}.overview-inline-detail .broadcast-table{width:100%;min-width:100%}.overview-inline-detail .detail-pagination{border-radius:0 0 14px 14px}.breakdown-detail-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;color:#20304a;border-bottom:1px solid #edf2f8;background:linear-gradient(135deg,#fbfdff 0%,#f2f7ff 100%)}.breakdown-detail-head strong{min-width:0;overflow:hidden;font-size:14px;font-weight:800;text-overflow:ellipsis;white-space:nowrap}.breakdown-detail-head span{flex:0 0 auto;color:#0f68b1;font-size:13px;font-weight:800}.breakdown-table-wrap{overflow-x:auto;overflow-y:hidden}.breakdown-table{min-width:1180px}.bug-title-link{color:#1677d2;font-weight:800;text-decoration:underline;text-underline-offset:3px}.bug-title-link:hover{color:#0958b8}.overview-child-list{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}.overview-child-card{min-width:0;padding:10px 12px;border:1px solid #edf2f8;border-radius:12px;background:linear-gradient(135deg,#fff 0%,#f8fbff 100%)}.overview-child-line{display:flex;align-items:baseline;justify-content:flex-start;gap:8px;color:#53657d;font-size:13px;font-weight:700}.overview-child-line strong{flex:0 0 auto;color:#0f68b1;font-size:16px;font-weight:800}.child-tags{margin-top:8px;padding:8px 10px}.overview-tags{display:grid;grid-template-columns:82px minmax(0,1fr);gap:10px;align-items:flex-start;margin:0;padding:10px 12px;border:1px solid #edf2f8;border-radius:12px;background:#f8fbff}.overview-tags.owner-tags{background:#fff}.overview-tags.module-tags{background:#f8fbff}.overview-tags .owner-label{display:inline-flex;align-items:center;justify-content:center;min-height:24px;padding:2px 8px;color:#607089;font-size:12px;font-weight:700;line-height:1.6;text-align:center;white-space:nowrap;border-radius:999px;background:#edf4ff}.overview-tags .owner-label::after{content:''}.owner-list{display:flex;flex:1;flex-wrap:wrap;gap:6px 8px;min-width:0;color:#607089;font-size:12px;font-weight:600;line-height:1.8}.owner-list i,.owner-list button{display:inline-flex;align-items:center;gap:4px;min-height:24px;padding:2px 8px;font-style:normal;border:1px solid #e4ebf5;border-radius:999px;background:#fff}.owner-list b{color:#0f68b1;font-size:13px;font-weight:800}.owner-tags .owner-label{color:#5f6f86;background:#f1f5f9}.owner-tags .owner-list i,.owner-list button{color:#53657d;border-color:#dce8f7;background:#f7fbff}.module-tags .owner-label{color:#607089;background:#edf4ff}.module-tags .owner-list i,.module-tags .owner-list button{color:#607089;border-color:#e4ebf5;background:#fff}.report-section{margin-top:18px}.report-section h4{margin:0 0 12px;color:#172033;font-size:16px;font-weight:800}.report-table-block{margin-bottom:16px;border:1px solid #e4ebf5;border-radius:14px;background:#fff;overflow:hidden}.table-title{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;border-bottom:1px solid #edf2f8;background:#f8fbff}.table-title strong{color:#20304a}.table-title span{color:#f05a4f;font-size:12px;font-weight:800}.broadcast-table{width:100%;border-collapse:collapse;table-layout:auto;font-size:13px}.broadcast-table th{padding:11px 12px;color:#324860;font-weight:800;text-align:center;white-space:nowrap;background:#f3f7fc}.broadcast-table td{padding:11px 12px;color:#344054;border-top:1px solid #edf2f8;text-align:center;vertical-align:middle;white-space:nowrap}.count-cell,.id-cell{color:#0f68b1;font-weight:800}.subject-cell{min-width:420px;line-height:1.6;text-align:left!important}.empty-cell{color:#8b98aa!important;text-align:center}.trend-toolbar{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:12px}.trend-summary{display:flex;flex-wrap:wrap;gap:10px;color:#667085;font-size:13px}.trend-stat{display:inline-flex;align-items:baseline;gap:4px;min-width:126px;padding:10px 14px;border:1px solid #e4ebf5;border-radius:14px;background:#fff;box-shadow:0 8px 18px rgba(39,65,96,.05)}.trend-stat-label{margin-right:4px;color:#607089;font-size:12px;font-weight:700}.trend-stat strong{color:#0f68b1;font-size:22px;font-weight:800}.trend-stat.created strong{color:#f05a4f}.trend-stat.fixed strong{color:#23b26d}.trend-stat.legacy strong{color:#6bb8ff}.report-section{margin-top:18px;overflow:hidden;border:1px solid #e4ebf5;border-radius:16px;background:linear-gradient(180deg,#fff 0%,#f8fbff 100%);box-shadow:0 8px 20px rgba(39,65,96,.04)}.report-section>.report-section-header{overflow:hidden;border-bottom:1px solid #e2edf9}.report-table-block{margin:16px;overflow-x:auto;overflow-y:hidden;border:1px solid #e4ebf5;border-radius:14px;background:#fff;box-shadow:0 8px 20px rgba(39,65,96,.05)}.table-title{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border-bottom:1px solid #edf2f8;background:linear-gradient(135deg,#fbfdff 0%,#f2f7ff 100%)}.table-title strong{display:inline-flex;align-items:center;gap:8px;color:#20304a;font-size:14px}.table-title strong::before{display:inline-block;width:6px;height:16px;content:'';border-radius:999px;background:#1890ff}.broadcast-table tbody tr:nth-child(even) td{background:#fbfdff}.subject-cell{min-width:420px;max-width:720px;white-space:normal!important}.detail-table th,.detail-table td{text-align:left}.detail-table .count-cell,.detail-table .id-cell{text-align:left}`
    },

    setDefaultProject () {
      if (this.selectedProjectId) {
        return
      }
      const defaultProject = this.projects.find(item => item.name === 'D&B')
      if (defaultProject) {
        this.handleProjectChange(defaultProject.id)
      }
    },

    handleProjectChange (value) {
      this.selectedProjectId = value
      const project = this.projects.find(item => item.id === value)
      this.selectedProjectName = project ? project.name : ''
      this.selectedProjectSpaceId = project ? project.spaceId : undefined
    },

    handleDateChange (dates) {
      this.dateRange = dates
    },

    async generateBroadcast () {
      if (!this.selectedProjectId) {
        this.$message.warning('请先选择项目')
        return
      }
      this.generating = true
      try {
        const reportDateRange = this.cloneDateRange(this.dateRange)
        this.activeTrendPoint = null
        this.detailPageMap = {}
        this.expandedDetailMap = {}
        this.activeBreakdownDetail = null
        this.breakdownPage = 1
        const groups = await this.fetchBugGroups(reportDateRange)
        this.reportDateRange = reportDateRange
        this.bugGroups = groups
        this.trendData = this.buildTrendData(groups, reportDateRange)
        this.reportText = this.buildReportText(groups, reportDateRange)
        this.$message.success('生成播报成功')
      } catch (error) {
        this.$message.error(error.message || '生成播报失败')
      } finally {
        this.generating = false
      }
    },

    async fetchBugGroups (dateRange) {
      const allBugResult = await this.searchBugWorkitems(this.buildCreatedBeforeEndCondition(dateRange))
      const allBugs = this.getBugResultList(allBugResult).map(item => this.withTransitionEvents(item))
      const createdList = allBugs.filter(item => this.isDateInRange(item.gmtCreate, dateRange))
      const closedList = this.getPeriodStatusItems(allBugs, CLOSED_STATUS_IDS, '__closedEventTime', dateRange)
      const closedIdMap = this.createIdMap(closedList)
      const fixedList = this.getPeriodStatusItems(allBugs, UNVERIFIED_STATUS_IDS, '__fixedEventTime', dateRange)
        .filter(item => !closedIdMap[this.getWorkitemUniqueId(item)])
      const repairedList = this.sortByEventTime(fixedList.map(item => ({
        ...item,
        __repairEventTime: item.__fixedEventTime
      })).concat(closedList.map(item => ({
        ...item,
        __repairEventTime: item.__closedEventTime
      }))), '__repairEventTime')
      const pendingList = allBugs
        .filter(item => PENDING_STATUS_IDS.indexOf(this.getStatusIdAtEnd(item, dateRange)) > -1)
        .map(item => this.attachStatusEnterTime(item, PENDING_STATUS_IDS, '__pendingEnterTime', dateRange))
      const unverifiedSourceList = allBugs
        .filter(item => UNVERIFIED_STATUS_IDS.indexOf(this.getStatusIdAtEnd(item, dateRange)) > -1)
        .map(item => this.attachStatusEnterTime(item, UNVERIFIED_STATUS_IDS, '__unverifiedEnterTime', dateRange))
      const unresolvedOverdue = pendingList.filter(item => this.getStayDaysByField(item, '__pendingEnterTime', dateRange) > 3)
      const unverifiedOverdue = unverifiedSourceList.filter(item => this.getStayDaysByField(item, '__unverifiedEnterTime', dateRange) > 3)
      return {
        allBugs,
        created: createdList,
        repaired: repairedList,
        fixed: fixedList,
        closed: closedList,
        pending: pendingList,
        nonOxiFixed: unverifiedSourceList,
        unresolvedOverdue,
        unverifiedOverdue,
        oxiPending: this.filterOxiBugs(pendingList),
        oxiFixed: this.filterOxiBugs(unverifiedSourceList),
        oxiUnresolvedOverdue: this.filterOxiBugs(unresolvedOverdue),
        oxiUnverifiedOverdue: this.filterOxiBugs(unverifiedOverdue)
      }
    },

    async searchBugWorkitems (conditions) {
      const response = await postAction(`${API_BASE_URL}/searchBugWorkitemsByAliyun`, {
        organizationId: ORGANIZATION_ID,
        token: this.getYunxiaoToken(),
        spaceId: this.selectedProjectSpaceId,
        conditions,
        page: 1,
        perPage: 200,
        fetchAll: true,
        sort: 'desc'
      })
      if (response.status !== 'SUCCESS') {
        throw new Error(response.data || response.msg || 'Bug数据获取失败')
      }
      return this.normalizeBugResult(response.data)
    },

    normalizeBugResult (data) {
      if (Array.isArray(data)) {
        return {
          list: data,
          totalCount: data.length
        }
      }
      const list = data && Array.isArray(data.list) ? data.list : []
      return {
        list,
        totalCount: data && typeof data.totalCount === 'number' ? data.totalCount : list.length
      }
    },

    getBugResultList (result) {
      return Array.isArray(result) ? result : (result && result.list) || []
    },

    getBugResultTotal (result) {
      return Array.isArray(result) ? result.length : (result && result.totalCount) || 0
    },

    withTransitionEvents (item) {
      return {
        ...item,
        __transitionEvents: this.normalizeTransitionEvents(item.activities || [])
      }
    },

    normalizeTransitionEvents (activities) {
      return activities
        .filter(item => item && item.eventType === 'workitem.transitioned')
        .map(item => ({
          eventTime: item.eventTime,
          oldStatus: this.getActivityStatusId(item.oldValue),
          newStatus: this.getActivityStatusId(item.newValue)
        }))
        .filter(item => item.eventTime && item.newStatus)
        .sort((a, b) => moment(a.eventTime).valueOf() - moment(b.eventTime).valueOf())
    },

    getActivityStatusId (value) {
      const list = Array.isArray(value) ? value : (value ? [value] : [])
      const status = list.find(item => item && (item.identifier || item.id || item.value || item.displayValue))
      return status ? String(status.identifier || status.id || status.value || status.displayValue) : ''
    },

    getTransitionEvents (item) {
      return item.__transitionEvents || []
    },

    getPeriodStatusItems (list, statusIds, eventField, dateRange) {
      const map = {}
      list.forEach(item => {
        const event = this.getFirstTransitionInRange(item, statusIds, dateRange)
        if (event) {
          const id = this.getWorkitemUniqueId(item)
          if (!map[id]) {
            map[id] = {
              ...item,
              [eventField]: event.eventTime
            }
          }
        }
      })
      return Object.values(map)
    },

    getFirstTransitionInRange (item, statusIds, dateRange) {
      return this.getTransitionEvents(item).find(event => {
        return statusIds.indexOf(event.newStatus) > -1 && this.isDateInRange(event.eventTime, dateRange)
      })
    },

    getLatestTransitionBefore (item, statusIds, time) {
      return this.getTransitionEvents(item).slice().reverse().find(event => {
        return statusIds.indexOf(event.newStatus) > -1 && moment(event.eventTime).isSameOrBefore(time)
      })
    },

    getStatusIdAtEnd (item, dateRange) {
      return this.getStatusIdAtTime(item, this.getEndTime(dateRange))
    },

    getStatusIdAtTime (item, time) {
      const target = moment(time)
      const events = this.getTransitionEvents(item)
      const previousEvents = events.filter(event => moment(event.eventTime).isSameOrBefore(target))
      if (previousEvents.length) {
        return previousEvents[previousEvents.length - 1].newStatus
      }
      const nextEvent = events.find(event => moment(event.eventTime).isAfter(target) && event.oldStatus)
      if (nextEvent) {
        return nextEvent.oldStatus
      }
      return this.getCurrentStatusId(item)
    },

    attachStatusEnterTime (item, statusIds, field, dateRange) {
      const event = this.getLatestTransitionBefore(item, statusIds, this.getEndTime(dateRange))
      return {
        ...item,
        [field]: event ? event.eventTime : this.getFallbackStatusEnterTime(item, field)
      }
    },

    getFallbackStatusEnterTime (item, field) {
      if (field === '__pendingEnterTime') {
        return item.gmtCreate
      }
      return item.updateStatusAt || item.gmtModified || item.gmtCreate
    },

    filterOxiBugs (list) {
      return list.filter(item => this.getEnvironmentValues(item).indexOf('oxi') > -1)
    },

    getEnvironmentValues (item) {
      const env = (item.customFieldValues || []).find(field => field.fieldId === OXI_ENVIRONMENT_FIELD_ID || field.fieldName === '环境')
      if (!env || !env.values) {
        return []
      }
      return env.values.map(value => value.identifier || value.displayValue).filter(Boolean)
    },

    createIdMap (list) {
      return list.reduce((map, item) => {
        map[this.getWorkitemUniqueId(item)] = true
        return map
      }, {})
    },

    sortByEventTime (list, field) {
      return list.slice().sort((a, b) => moment(b[field]).valueOf() - moment(a[field]).valueOf())
    },

    getStartTime (dateRange) {
      const targetRange = dateRange || this.dateRange
      return targetRange[0].clone().startOf('day')
    },

    getEndTime (dateRange) {
      const targetRange = dateRange || this.dateRange
      return targetRange[1].clone().endOf('day')
    },

    isDateInRange (time, dateRange) {
      return time ? moment(time).isBetween(this.getStartTime(dateRange), this.getEndTime(dateRange), undefined, '[]') : false
    },

    cloneDateRange (dateRange) {
      return [dateRange[0].clone(), dateRange[1].clone()]
    },

    getReportDateRange () {
      return this.reportDateRange || this.dateRange
    },

    formatDateRange (dateRange) {
      const start = dateRange[0].format('YYYY.M.D')
      const end = dateRange[1].format('YYYY.M.D')
      return dateRange[0].isSame(dateRange[1], 'day') ? start : `${start} - ${end}`
    },

    getSectionPage (key) {
      return this.detailPageMap[key] || 1
    },

    getSectionTotalPages (section) {
      return Math.max(1, Math.ceil(section.total / this.pageSize))
    },

    getOverdueSection (key) {
      return this.overdueSections.find(section => section.key === key) || {
        key,
        title: '',
        total: 0,
        rows: []
      }
    },

    canOpenBreakdownDetail (group) {
      return group && ['nonOxi', 'oxi'].indexOf(group.key) > -1
    },

    isOverviewItemBreakdownActive (groupKey, itemKey) {
      return this.isBreakdownDetailActive(groupKey, itemKey, '', 'all', '')
    },

    isOverviewPriorityActive (groupKey, itemKey) {
      return this.isBreakdownDetailActive(groupKey, itemKey, '', 'priority', '')
    },

    toggleOverviewItemBreakdown (group, item) {
      if (!this.canOpenBreakdownDetail(group)) {
        return
      }
      if (this.isOverviewItemBreakdownActive(group.key, item.key)) {
        this.activeBreakdownDetail = null
        return
      }
      this.breakdownPage = 1
      this.activeBreakdownDetail = {
        groupKey: group.key,
        itemKey: item.key,
        itemLabel: item.label,
        childKey: '',
        childLabel: '',
        sourceKey: item.key,
        groupLabel: item.groupLabel,
        type: 'all',
        name: ''
      }
    },

    isBreakdownDetailActive (groupKey, itemKey, childKey, type, name) {
      const detail = this.activeBreakdownDetail
      return !!detail && detail.groupKey === groupKey && detail.itemKey === itemKey && detail.childKey === (childKey || '') && detail.type === type && detail.name === name
    },

    toggleOverviewPriorityBreakdown (group, item) {
      if (!this.canOpenBreakdownDetail(group)) {
        return
      }
      if (this.isOverviewPriorityActive(group.key, item.key)) {
        this.activeBreakdownDetail = null
        return
      }
      this.breakdownPage = 1
      this.activeBreakdownDetail = {
        groupKey: group.key,
        itemKey: item.key,
        itemLabel: item.label,
        childKey: '',
        childLabel: '',
        sourceKey: item.key,
        groupLabel: item.groupLabel,
        type: 'priority',
        name: ''
      }
    },

    isItemBreakdownExpanded (groupKey, itemKey) {
      const detail = this.activeBreakdownDetail
      return !!detail && detail.groupKey === groupKey && detail.itemKey === itemKey
    },

    handleBreakdownTagClick (group, item, child, type, name) {
      if (!this.canOpenBreakdownDetail(group)) {
        return
      }
      const childKey = child ? child.key : ''
      if (this.isBreakdownDetailActive(group.key, item.key, childKey, type, name)) {
        this.activeBreakdownDetail = null
        return
      }
      this.breakdownPage = 1
      this.activeBreakdownDetail = {
        groupKey: group.key,
        itemKey: item.key,
        itemLabel: item.label,
        childKey,
        childLabel: child ? child.label : '',
        sourceKey: child ? child.key : item.key,
        groupLabel: child ? child.groupLabel : item.groupLabel,
        type,
        name
      }
    },

    getBreakdownDetailRows () {
      const detail = this.activeBreakdownDetail
      if (!detail) {
        return []
      }
      const list = this.filterBreakdownList(detail)
      if (detail.type !== 'priority' && this.isOverdueSourceKey(detail.sourceKey)) {
        return this.buildDetailRows(list, this.getOverdueStayFieldBySourceKey(detail.sourceKey))
      }
      return this.buildBreakdownRows(list)
    },

    getBreakdownDetailTitle () {
      const detail = this.activeBreakdownDetail
      if (!detail) {
        return ''
      }
      if (detail.type === 'all') {
        return `${detail.itemLabel}明细`
      }
      if (detail.type === 'priority') {
        return `紧急/高优先级：${detail.itemLabel}`
      }
      const typeLabel = detail.type === 'module' ? '模块名称' : detail.groupLabel || '负责人'
      return `${typeLabel}：${detail.name}`
    },

    isOverdueSourceKey (sourceKey) {
      return ['unresolvedOverdue', 'unverifiedOverdue', 'oxiUnresolvedOverdue', 'oxiUnverifiedOverdue'].indexOf(sourceKey) > -1
    },

    getOverdueStayFieldBySourceKey (sourceKey) {
      return String(sourceKey || '').toLowerCase().indexOf('unverified') > -1 ? '__unverifiedEnterTime' : '__pendingEnterTime'
    },

    filterBreakdownList (detail) {
      const list = this.bugGroups[detail.sourceKey] || []
      if (detail.type === 'all') {
        return list
      }
      if (detail.type === 'priority') {
        return list.filter(item => this.isHighPriority(item))
      }
      if (detail.type === 'module') {
        return list.filter(item => this.getLabelNames(item).indexOf(detail.name) > -1)
      }
      const field = detail.groupLabel === '验证人' ? 'verifier' : 'assignedTo'
      return list.filter(item => this.getUserName(item[field]) === detail.name)
    },

    buildBreakdownRows (list) {
      return list.slice().sort((a, b) => moment(b.gmtCreate || 0).valueOf() - moment(a.gmtCreate || 0).valueOf()).map(item => ({
        id: this.getWorkitemUniqueId(item),
        labels: this.getLabels(item),
        bugId: this.getBugId(item),
        subject: this.getBugSubject(item),
        status: this.getStatus(item),
        priority: this.getPriority(item),
        createdAt: this.formatDateTime(item.gmtCreate),
        assignee: this.getUserName(item.assignedTo),
        verifier: this.getUserName(item.verifier),
        url: this.getBugDetailUrl(item)
      }))
    },

    isOverviewDetailExpanded (key) {
      return !!this.expandedDetailMap[key]
    },

    toggleOverviewDetail (key) {
      this.$set(this.expandedDetailMap, key, !this.expandedDetailMap[key])
      if (!this.detailPageMap[key]) {
        this.$set(this.detailPageMap, key, 1)
      }
    },

    getPagedRows (section) {
      const page = this.getSectionPage(section.key)
      const start = (page - 1) * this.pageSize
      return section.rows.slice(start, start + this.pageSize)
    },

    getBreakdownPage () {
      return Math.min(Math.max(this.breakdownPage, 1), this.getBreakdownTotalPages())
    },

    getBreakdownTotalPages () {
      return Math.max(1, Math.ceil(this.activeBreakdownRows.length / this.pageSize))
    },

    getPagedBreakdownRows () {
      const page = this.getBreakdownPage()
      const start = (page - 1) * this.pageSize
      return this.activeBreakdownRows.slice(start, start + this.pageSize)
    },

    handleBreakdownPageChange (page) {
      this.breakdownPage = Math.min(Math.max(page, 1), this.getBreakdownTotalPages())
    },

    handleSectionPageChange (key, page) {
      this.$set(this.detailPageMap, key, page)
    },

    buildSummaryMetric (key, label, list, tone) {
      return {
        key,
        label,
        tone,
        count: list.length,
        highPriorityCount: this.countHighPriority(list)
      }
    },

    buildCreatedBeforeEndCondition (dateRange) {
      const targetRange = dateRange || this.dateRange
      return this.stringifyConditions([
        this.createDateBeforeFilter('gmtCreate', targetRange[1].format('YYYY-MM-DD'))
      ])
    },

    stringifyConditions (filters) {
      return JSON.stringify({
        conditionGroups: [filters]
      })
    },

    createDateBeforeFilter (fieldIdentifier, date) {
      return {
        fieldIdentifier,
        operator: 'BETWEEN',
        value: ['1970-01-01 00:00:00'],
        toValue: `${date} 23:59:59`,
        className: 'dateTime',
        format: 'input'
      }
    },

    buildOverviewSection (key, title, list) {
      return {
        key,
        title,
        total: list.length,
        highPriorityTotal: this.countHighPriority(list),
        rows: this.groupByLabel(list)
      }
    },

    periodTitlePrefix (dateRange) {
      const targetRange = dateRange || this.getReportDateRange()
      const start = targetRange[0]
      const end = targetRange[1]
      if (start.isSame(end, 'day') && start.isSame(moment(), 'day')) {
        return '今日'
      }
      if (start.isSame(end, 'day')) {
        return start.format('M.D')
      }
      return `${start.format('M.D')}-${end.format('M.D')}`
    },

    groupByUser (list, field) {
      const map = {}
      list.forEach(item => {
        const name = this.getUserName(item[field])
        map[name] = (map[name] || 0) + 1
      })
      return Object.keys(map).map(name => ({ name, count: map[name] })).sort((a, b) => b.count - a.count)
    },

    groupByLabelCount (list) {
      return this.groupByLabel(list).map(item => ({
        name: item.label,
        count: item.count
      }))
    },

    countHighPriority (list) {
      return list.filter(item => this.isHighPriority(item)).length
    },

    buildReportText (groups, dateRange) {
      return [
        `【云效Bug情况播报】 ${this.formatDateRange(dateRange)}`,
        '',
        '一、Bug明细',
        this.renderSimpleSection('新增Bug', groups.created),
        this.renderSimpleSection('修复Bug', groups.repaired),
        this.renderSimpleSection('关闭Bug', groups.closed),
        this.renderSimpleSection('待验证Bug', groups.fixed),
        this.renderSimpleSection('待修复Bug', groups.pending),
        '',
        this.renderDetailSection('超过3天未解决Bug', groups.unresolvedOverdue),
        this.renderDetailSection('超过3天未验证Bug', groups.unverifiedOverdue)
      ].join('\n')
    },

    renderSimpleSection (title, list, countLabel) {
      return [
        `${title}：${list.length}个`,
        `| 标签名称 | ${countLabel} | 优先级 | 负责人 | 验证人 |`,
        '| --- | --- | --- | --- | --- |',
        ...this.groupByLabel(list).map(item => `| ${item.label} | ${item.count} | ${item.priority} | ${item.assignee} | ${item.verifier} |`),
        ''
      ].join('\n')
    },

    buildDetailRows (list, stayField) {
      return list.slice().sort((a, b) => this.getStayDaysByField(b, stayField) - this.getStayDaysByField(a, stayField)).map(item => ({
        id: item.id,
        labels: this.getLabels(item),
        bugId: this.getBugId(item),
        subject: this.getBugSubject(item),
        stayDays: this.getStayDaysByField(item, stayField),
        assignee: this.getUserName(item.assignedTo),
        verifier: this.getUserName(item.verifier),
        url: this.getBugDetailUrl(item)
      }))
    },

    renderDetailSection (title, list) {
      const stayField = title.indexOf('未验证') > -1 ? '__unverifiedEnterTime' : '__pendingEnterTime'
      return [
        `${title}：${list.length}个`,
        '| 模块名称 | Bug ID | bug标题 | 停留天数 | 负责人 | 验证人 |',
        '| --- | --- | --- | --- | --- | --- |',
        ...list.slice().sort((a, b) => this.getStayDaysByField(b, stayField) - this.getStayDaysByField(a, stayField)).slice(0, 20).map(item => `| ${this.getLabels(item)} | ${this.getBugId(item)} | ${this.getBugSubject(item)} | ${this.getStayDaysByField(item, stayField)} | ${this.getUserName(item.assignedTo)} | ${this.getUserName(item.verifier)} |`),
        ''
      ].join('\n')
    },

    groupByLabel (list) {
      const map = {}
      list.forEach(item => {
        // 一个 Bug 可能有多个标签，播报按每个 labels[].name 分别聚合数量。
        this.getLabelNames(item).forEach(label => {
          if (!map[label]) {
            map[label] = {
              label,
              count: 0,
              highPriorityCount: 0,
              assignee: this.getUserName(item.assignedTo),
              verifier: this.getUserName(item.verifier)
            }
          }
          map[label].count += 1
          if (this.isHighPriority(item)) {
            map[label].highPriorityCount += 1
          }
        })
      })
      return Object.values(map).sort((a, b) => b.count - a.count)
    },

    buildTrendData (groups, dateRange) {
      const days = this.getDateList(dateRange)
      return days.map(date => ({
        date,
        created: this.countByDate(groups.created, date, 'gmtCreate'),
        fixed: this.countByDate(groups.repaired, date, '__repairEventTime'),
        legacy: this.countPendingAtDate(groups.allBugs || [], date)
      }))
    },

    createEmptyTrend () {
      return this.getDateList(this.getReportDateRange()).map(date => ({ date, created: 0, fixed: 0, legacy: 0 }))
    },

    getDateList (dateRange) {
      const targetRange = dateRange || this.dateRange
      const dates = []
      const current = targetRange[0].clone()
      const end = targetRange[1].clone()
      while (current.isSameOrBefore(end, 'day')) {
        dates.push(current.format('YYYY-MM-DD'))
        current.add(1, 'day')
      }
      return dates
    },

    countByDate (list, date, field) {
      return list.filter(item => item[field] && moment(item[field]).format('YYYY-MM-DD') === date).length
    },

    countPendingAtDate (list, date) {
      const time = moment(`${date} 23:59:59`)
      return list.filter(item => {
        return moment(item.gmtCreate).isSameOrBefore(time) && PENDING_STATUS_IDS.indexOf(this.getStatusIdAtTime(item, time)) > -1
      }).length
    },

    getLabelNames (item) {
      return item.labels && item.labels.length ? item.labels.map(label => label.name || '-').filter(Boolean) : ['-']
    },

    getLabels (item) {
      return this.getLabelNames(item).join('、')
    },

    getPriority (item) {
      const priority = (item.customFieldValues || []).find(field => field.fieldId === 'priority' || field.fieldName === '优先级')
      return priority && priority.values && priority.values.length ? priority.values[0].displayValue : '-'
    },

    isHighPriority (item) {
      const priority = this.getPriority(item)
      return priority.indexOf('紧急') > -1 || priority.indexOf('高') > -1
    },

    getBugId (item) {
      return item.serialNumber || item.id || '-'
    },

    getBugSubject (item) {
      return item.subject || '-'
    },

    getStatus (item) {
      return item.status ? item.status.displayName || item.status.name || '-' : '-'
    },

    formatDateTime (time) {
      return time ? moment(time).format('YYYY.M.D HH:mm') : '-'
    },

    getBugDetailUrl (item) {
      const workitemId = this.getWorkitemUniqueId(item)
      const spaceId = this.selectedProjectSpaceId || this.selectedProjectId || ''
      return `https://devops.aliyun.com/projex/project/${spaceId}/bug#viewIdentifier=${YUNXIAO_BUG_VIEW_IDENTIFIER}&openWorkitemIdentifier=${workitemId}`
    },

    getCurrentStatusId (item) {
      return item.status ? String(item.status.id || item.status.identifier || item.status.nameEn || item.status.name || '') : ''
    },

    getWorkitemUniqueId (item) {
      return item.id || item.identifier || item.serialNumber || ''
    },

    getUserName (user) {
      return user ? user.name || '-' : '-'
    },

    getStayDaysByField (item, field, dateRange) {
      const time = item[field]
      return time ? Math.max(0, this.getEndTime(dateRange || this.getReportDateRange()).diff(moment(time), 'days')) : 0
    },

    showTrendTooltip (point) {
      this.activeTrendPoint = point
    },

    hideTrendTooltip () {
      this.activeTrendPoint = null
    },

    scaleLine (value) {
      return this.chartBaseY - (value / this.maxChartValue) * (this.chartBaseY - this.chartTopY)
    },

    scaleBar (value, direction) {
      const maxHeight = direction === 'down' ? this.chartBottomY - this.chartBaseY : this.chartBaseY - this.chartTopY
      return Math.max(0, (value / this.maxChartValue) * maxHeight)
    }
  }
}
</script>

<style scoped>
.bug-broadcast-page {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  height: calc(100vh - 64px);
  min-height: 0;
  overflow: hidden;
  padding: 24px;
  background:
    radial-gradient(circle at top left, rgba(24, 144, 255, 0.13), transparent 32%),
    linear-gradient(135deg, #f7fbff 0%, #f5f7fb 45%, #fff 100%);
}

.broadcast-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 360px;
  color: #8a98ac;
  font-size: 14px;
}

.broadcast-empty-icon {
  margin-bottom: 12px;
  color: #b8c5d8;
  font-size: 36px;
}

.filter-card,
.report-card {
  border-radius: 20px;
  box-shadow: 0 16px 40px rgba(28, 48, 78, 0.08);
}

.filter-card {
  flex: 0 0 auto;
  z-index: 20;
}

.filter-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  max-width: 980px;
}

.filter-row::before,
.filter-row::after {
  display: none;
}

.project-filter-col,
.date-filter-col {
  flex: 0 0 300px;
  width: 300px;
  max-width: 300px;
}

.button-filter-col {
  display: flex;
  align-items: flex-end;
  flex: 0 0 140px;
  width: 140px;
  max-width: 140px;
  margin-left: 16px;
}

.field-label {
  display: block;
  margin-bottom: 8px;
  color: #334155;
  font-weight: 600;
}

.project-select,
.date-picker {
  width: 100%;
}

.date-picker {
  min-width: 300px;
}

.generate-btn {
  height: 32px;
  line-height: 30px;
}

.generate-btn {
  position: relative;
  overflow: hidden;
  font-weight: 700;
}

.generate-btn[disabled],
.generate-btn[disabled]:hover,
.generate-btn[disabled]:focus {
  color: #fff;
  border-color: #1890ff;
  background: #1890ff;
  opacity: 1;
}

.generate-btn[disabled]::after,
.generate-btn[disabled]:hover::after,
.generate-btn[disabled]:focus::after {
  position: absolute;
  inset: 0;
  content: '';
  background: rgba(255, 255, 255, 0.48);
}

.content-row {
  flex: 1;
  min-height: 0;
  margin-top: 24px;
  overflow: hidden;
}

.content-col {
  height: 100%;
}

.report-card {
  height: 100%;
  min-height: 0;
  background: transparent;
  box-shadow: none;
}

.report-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 18px;
  border: 1px solid #e8edf5;
  border-radius: 16px;
  background: #fbfdff;
}

.report-panel {
  display: grid;
  grid-template-columns: minmax(260px, 1fr) minmax(260px, 1fr) minmax(420px, 1.45fr);
  gap: 18px;
  align-items: stretch;
  color: #223047;
}

.summary-panel {
  order: 1;
  overflow: hidden;
  min-height: 100%;
  border: 1px solid #e4ebf5;
  border-radius: 16px;
  background: linear-gradient(180deg, #ffffff 0%, #f8fbff 100%);
  box-shadow: 0 8px 20px rgba(39, 65, 96, 0.04);
}

.summary-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid #e2edf9;
  background: linear-gradient(135deg, #eaf4ff 0%, #f5faff 100%);
}

.summary-panel-header h3 {
  margin: 0;
  color: #17345f;
  font-size: 18px;
  font-weight: 800;
}

.summary-panel-header span {
  flex: 0 0 auto;
  color: #20304a;
  font-size: 16px;
  font-weight: 800;
}

.summary-metric-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  padding: 16px;
}

.summary-metric-item {
  min-width: 0;
  padding: 12px;
  border: 1px solid #edf2f8;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.9);
}

.summary-metric-label {
  display: flex;
  align-items: center;
  gap: 0;
  min-height: 20px;
  color: #20304a;
  font-size: 13px;
  font-weight: 700;
}

.summary-metric-label i {
  flex: 0 0 auto;
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: #6bb8ff;
}

.summary-metric-label span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.summary-metric-value {
  display: flex;
  align-items: baseline;
  gap: 5px;
  margin-top: 12px;
  color: #0f68b1;
}

.summary-metric-value strong {
  font-size: 28px;
  font-weight: 850;
  line-height: 1;
}

.summary-metric-value span {
  color: #607089;
  font-size: 12px;
  font-weight: 700;
}

.summary-metric-priority {
  margin-top: 8px;
  color: #fa8c16;
  font-size: 12px;
  font-weight: 800;
}

.metric-red .summary-metric-label i,
.trend-stat.created i {
  background: #f05a4f;
}

.metric-green .summary-metric-label i {
  background: #23b26d;
}

.metric-blue .summary-metric-label i {
  background: #6bb8ff;
}

.metric-purple .summary-metric-label i {
  background: #6f7bd9;
}

.metric-orange .summary-metric-label i {
  background: #fa8c16;
}

.metric-rose .summary-metric-label i {
  background: #c8476f;
}

.metric-red .summary-metric-value strong,
.metric-green .summary-metric-value strong,
.metric-blue .summary-metric-value strong,
.metric-purple .summary-metric-value strong,
.metric-orange .summary-metric-value strong,
.metric-rose .summary-metric-value strong {
  color: #0f68b1;
}

.dashboard-trend {
  order: 1;
  margin-bottom: 0 !important;
}

.trend-panel {
  margin-bottom: 18px;
  overflow: hidden;
  border: 1px solid #e4ebf5;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 8px 20px rgba(39, 65, 96, 0.04);
}

.trend-content {
  padding: 18px 20px 16px;
  background:
    radial-gradient(circle at 90% 8%, rgba(107, 184, 255, 0.14), transparent 28%),
    linear-gradient(180deg, #fff 0%, #f8fbff 100%);
}

.report-section-header {
  padding: 12px 18px;
  border-bottom: 1px solid #e2edf9;
  background: linear-gradient(135deg, #eaf4ff 0%, #f5faff 100%);
}

.report-section-header h3 {
  margin: 0;
  color: #17345f;
  font-size: 18px;
  font-weight: 800;
}

.overview-head {
  display: block;
  grid-column: 1 / -1;
  order: 2;
}

.overview-list {
  padding: 0;
  color: #20304a;
  font-size: 14px;
}

.overview-group {
  overflow: hidden;
  margin-bottom: 18px;
  border: 1px solid #e4ebf5;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 8px 20px rgba(39, 65, 96, 0.04);
}

.overview-group + .overview-group {
  margin-top: 0;
}

.overview-group-title {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 16px;
  padding: 12px 18px;
  color: #17345f;
  font-size: 18px;
  font-weight: 800;
  border-bottom: 1px solid #e2edf9;
  background: linear-gradient(135deg, #eaf4ff 0%, #f5faff 100%);
}

.overview-item {
  display: grid;
  grid-template-columns: minmax(220px, 280px) minmax(0, 1fr);
  gap: 12px 18px;
  align-items: flex-start;
  margin: 12px 16px;
  padding: 14px 16px;
  border: 1px solid rgba(213, 225, 241, 0.88);
  border-radius: 14px;
  background: linear-gradient(135deg, #ffffff 0%, #f9fcff 100%);
  box-shadow: 0 8px 20px rgba(39, 65, 96, 0.04);
}

.overview-metric {
  min-width: 0;
}

.overview-line {
  display: flex;
  flex-wrap: nowrap;
  align-items: baseline;
  justify-content: flex-start;
  gap: 6px;
  color: #20304a;
  font-weight: 700;
}

.overview-name {
  flex: 0 0 auto;
  white-space: nowrap;
  text-align: left;
}

.overview-name::after {
  content: '：';
}

.overview-count {
  flex: 0 0 auto;
  color: #0f68b1;
  font-size: 20px;
  font-weight: 800;
  letter-spacing: 0.2px;
  white-space: nowrap;
}

.overview-priority {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  margin-top: 8px;
  padding: 3px 10px;
  color: #fa8c16;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.6;
  border: 1px solid rgba(250, 140, 22, 0.22);
  border-radius: 999px;
  background: rgba(255, 241, 230, 0.92);
}

.overview-priority-btn {
  font-family: inherit;
  cursor: pointer;
  transition: all 0.18s ease;
}

.overview-priority-btn:hover,
.overview-priority-btn.active {
  color: #d46b08;
  border-color: rgba(250, 140, 22, 0.42);
  background: #fff3e6;
  box-shadow: 0 4px 10px rgba(250, 140, 22, 0.12);
}

.overview-detail-btn {
  flex: 0 0 auto;
  width: fit-content;
  margin-left: 8px;
  font-size: 12px;
  font-weight: 700;
  border-radius: 999px;
}

.overview-inline-detail {
  position: relative;
  grid-column: 1 / -1;
  overflow: hidden;
  margin-top: 10px;
  padding: 12px;
  border: 1px solid #c7ddf5;
  border-left: 6px solid #1890ff;
  border-radius: 14px;
  background:
    linear-gradient(180deg, rgba(232, 244, 255, 0.94) 0%, rgba(240, 247, 255, 0.98) 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.96), 0 10px 24px rgba(31, 80, 128, 0.1);
}

.overview-inline-detail .broadcast-table {
  width: 100%;
  overflow: hidden;
  border: 1px solid #cfe0f3;
  border-radius: 12px 12px 0 0;
  background: #fff;
  box-shadow: 0 8px 18px rgba(31, 80, 128, 0.06);
}

.overview-inline-detail .detail-pagination {
  margin-top: 0;
  border: 1px solid #cfe0f3;
  border-top: 0;
  border-radius: 0 0 12px 12px;
  background: linear-gradient(135deg, #f8fbff 0%, #eef6ff 100%);
}

.breakdown-inline-detail {
  margin-top: 10px;
}

.breakdown-detail-head {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 12px;
  padding: 11px 14px;
  color: #20304a;
  border: 1px solid #cfe0f3;
  border-bottom: 0;
  border-radius: 12px 12px 0 0;
  background: linear-gradient(135deg, #eaf5ff 0%, #f8fbff 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.96);
}

.breakdown-detail-head strong {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  overflow: hidden;
  color: #17345f;
  font-size: 14px;
  font-weight: 800;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.breakdown-detail-head strong::before {
  display: inline-block;
  width: 6px;
  height: 16px;
  margin-right: 8px;
  content: '';
  border-radius: 999px;
  background: linear-gradient(180deg, #1890ff 0%, #6bb8ff 100%);
}

.breakdown-table-wrap {
  overflow-x: auto;
  overflow-y: hidden;
  border-right: 1px solid #cfe0f3;
  border-left: 1px solid #cfe0f3;
  background: #fff;
}

.breakdown-table {
  min-width: 1180px;
  border-radius: 0;
}

.breakdown-table th {
  color: #234a74;
  border-top: 1px solid #d8e8f8;
  background: #e9f4ff;
}

.breakdown-table td {
  background: #fff;
}

.breakdown-table tbody tr:nth-child(even) td {
  background: #fff;
}

.breakdown-table tbody tr:hover td {
  background: #eaf5ff;
}

.bug-title-link {
  color: #1677d2;
  font-weight: 800;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.bug-title-link:hover {
  color: #0958b8;
}

.overview-sub-item {
  margin-left: 42px;
  background: linear-gradient(135deg, #fbfdff 0%, #f7faff 100%);
  box-shadow: none;
}

.overview-sub-line {
  color: #7a8798;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.8;
}

.overview-sub-line .overview-name {
  flex-basis: auto;
  color: #7a8798;
  font-weight: 600;
  text-align: left;
}

.overview-sub-line .overview-count {
  color: #6b7a90;
  font-size: 15px;
}

.overview-sub-line .overview-priority {
  color: #a65f2b;
  font-size: 12px;
  font-weight: 600;
  background: rgba(255, 247, 230, 0.86);
}

.overview-detail {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.overview-child-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
}

.overview-child-card {
  min-width: 0;
  padding: 10px 12px;
  border: 1px solid #edf2f8;
  border-radius: 12px;
  background: linear-gradient(135deg, #ffffff 0%, #f8fbff 100%);
}

.overview-child-line {
  display: flex;
  align-items: baseline;
  justify-content: flex-start;
  gap: 8px;
  color: #53657d;
  font-size: 13px;
  font-weight: 700;
}

.overview-child-line strong {
  flex: 0 0 auto;
  color: #0f68b1;
  font-size: 16px;
  font-weight: 800;
}

.child-tags {
  margin-top: 8px;
  padding: 8px 10px;
}

.overview-tags {
  display: grid;
  grid-template-columns: 82px minmax(0, 1fr);
  gap: 10px;
  align-items: flex-start;
  margin: 0;
  padding: 10px 12px;
  border: 1px solid #edf2f8;
  border-radius: 12px;
  background: #f8fbff;
}

.overview-tags.owner-tags {
  background: #f8fbff;
}

.overview-tags.module-tags {
  background: #f8fbff;
}

.overview-tags .owner-label {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 24px;
  padding: 2px 8px;
  color: #607089;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.6;
  text-align: center;
  white-space: nowrap;
  border-radius: 999px;
  background: #edf4ff;
}

.overview-tags .owner-label::after {
  content: '';
}

.owner-list {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  gap: 6px 8px;
  min-width: 0;
  color: #607089;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.8;
}

.owner-list i,
.owner-list button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 24px;
  padding: 2px 8px;
  font-family: inherit;
  font-style: normal;
  border: 1px solid #e4ebf5;
  border-radius: 999px;
  background: #fff;
}

.owner-list button {
  cursor: default;
}

.owner-list button[disabled] {
  opacity: 1;
}

.owner-list .detail-chip {
  cursor: pointer;
  transition: all 0.18s ease;
}

.owner-list .detail-chip:hover,
.owner-list .detail-chip.active {
  color: #0f68b1;
  border-color: rgba(24, 144, 255, 0.42);
  background: #edf7ff;
  box-shadow: 0 4px 10px rgba(24, 144, 255, 0.1);
}

.owner-list b {
  color: #0f68b1;
  font-size: 13px;
  font-weight: 800;
}

.owner-tags .owner-label {
  color: #607089;
  background: #edf4ff;
}

.owner-tags .owner-list i,
.owner-tags .owner-list button {
  color: #607089;
  border-color: #e4ebf5;
  background: #fff;
}

.module-tags .owner-label {
  color: #607089;
  background: #edf4ff;
}

.module-tags .owner-list i,
.module-tags .owner-list button {
  color: #607089;
  border-color: #e4ebf5;
  background: #fff;
}

.broadcast-table {
  width: max-content;
  min-width: 100%;
  border-collapse: collapse;
  table-layout: auto;
  font-size: 13px;
}

.broadcast-table th {
  padding: 12px 14px;
  color: #324860;
  font-weight: 800;
  text-align: center;
  white-space: nowrap;
  background: #f3f7fc;
}

.broadcast-table td {
  padding: 12px 14px;
  color: #344054;
  border-top: 1px solid #edf2f8;
  text-align: center;
  vertical-align: middle;
  white-space: nowrap;
  background: #fff;
}

.broadcast-table tbody tr:nth-child(even) td {
  background: #fbfdff;
}

.broadcast-table tbody tr:hover td {
  background: #f2f8ff;
}

.overview-inline-detail .breakdown-table tbody tr td,
.overview-inline-detail .breakdown-table tbody tr:nth-child(even) td {
  background: #fff;
}

.overview-inline-detail .breakdown-table tbody tr:hover td {
  background: #eaf5ff;
}

.count-cell,
.id-cell {
  color: #0f68b1;
  font-weight: 800;
}

.subject-cell {
  min-width: 420px;
  max-width: 720px;
  line-height: 1.6;
  text-align: left !important;
  white-space: normal !important;
}

.detail-table th:nth-child(3),
.detail-table td:nth-child(3) {
  width: auto;
}

.detail-table th,
.detail-table td {
  text-align: left;
}

.detail-table .count-cell,
.detail-table .id-cell {
  text-align: left;
}

.empty-cell {
  color: #8b98aa !important;
  text-align: center;
}

.detail-pagination {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 14px;
  padding: 12px 14px 14px;
  border-top: 1px solid #edf2f8;
  background: #fbfdff;
}

.pagination-total {
  color: #607089;
  font-size: 12px;
  font-weight: 600;
}

.pagination-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.pagination-page {
  min-width: 48px;
  color: #20304a;
  font-size: 12px;
  font-weight: 700;
  text-align: center;
}

.trend-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
}

.trend-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  color: #667085;
  font-size: 13px;
}

.trend-stat {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  min-width: 126px;
  padding: 10px 14px;
  border: 1px solid #e4ebf5;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 8px 18px rgba(39, 65, 96, 0.05);
}

.trend-stat-label {
  margin-right: 4px;
  color: #607089;
  font-size: 12px;
  font-weight: 700;
}

.trend-stat strong {
  color: #0f68b1;
  font-size: 22px;
  font-weight: 800;
}

.trend-stat.created strong {
  color: #f05a4f;
}

.trend-stat.fixed strong {
  color: #23b26d;
}

.trend-stat.legacy strong {
  color: #6bb8ff;
}

.chart-legend {
  display: flex;
  justify-content: flex-end;
  gap: 14px;
  color: #445166;
  font-size: 12px;
}

.legend-dot,
.legend-line {
  display: inline-block;
  margin-right: 5px;
  vertical-align: middle;
}

.legend-dot {
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

.legend-line {
  width: 16px;
  height: 3px;
  border-radius: 999px;
}

.red {
  background: #f05a4f;
}

.green {
  background: #23b26d;
}

.blue {
  background: #6bb8ff;
}

.chart-wrap {
  position: relative;
  height: 260px;
  padding: 12px 8px 0;
  border: 1px solid #edf2f8;
  border-radius: 16px;
  background: #fff;
}

.chart-wrap svg {
  width: 100%;
  height: 100%;
}

.grid-lines line {
  stroke: #eef2f7;
  stroke-width: 1;
}

.axis-texts text {
  fill: #7b8797;
  font-size: 12px;
  text-anchor: end;
}

.base-axis {
  stroke: #d8dee8;
  stroke-width: 1.4;
}

.area-path {
  fill: rgba(107, 184, 255, 0.14);
}

.legacy-line {
  fill: none;
  stroke: #6bb8ff;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 3;
}

.legacy-dot {
  fill: #fff;
  stroke: #6bb8ff;
  stroke-width: 2;
}

.created-bar {
  fill: #f05a4f;
}

.fixed-bar {
  fill: #23b26d;
}

.hover-zone {
  fill: transparent;
  cursor: pointer;
}

.axis-label {
  fill: #475569;
  font-size: 12px;
  font-weight: 700;
  text-anchor: middle;
}

.trend-tooltip {
  position: absolute;
  top: 38px;
  z-index: 2;
  min-width: 132px;
  padding: 12px 14px;
  color: #5d6878;
  font-size: 12px;
  line-height: 2;
  pointer-events: none;
  border: 1px solid #eef2f7;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.96);
  box-shadow: 0 14px 34px rgba(31, 45, 61, 0.12);
}

.tooltip-date {
  margin-bottom: 4px;
  color: #344054;
  font-weight: 800;
}

@media (max-width: 768px) {
  .bug-broadcast-page {
    height: calc(100vh - 64px);
    padding: 16px;
  }

  .filter-row {
    max-width: none;
  }

  .project-filter-col,
  .date-filter-col,
  .button-filter-col {
    flex: 0 0 100%;
    width: 100%;
    max-width: 100%;
  }

  .button-filter-col {
    margin-left: 0;
  }

  .date-picker {
    min-width: 0;
  }

  .overview-tags {
    grid-template-columns: max-content 1fr;
  }

  .overview-item {
    grid-template-columns: 1fr;
  }

  .overview-sub-item {
    margin-left: 18px;
  }

  .overview-tags {
    grid-template-columns: 1fr;
  }

  .trend-toolbar {
    align-items: flex-start;
    flex-direction: column;
  }

  .broadcast-table {
    min-width: 680px;
  }
}

/*noinspection CssUnusedSymbol*/
/deep/ .ant-calendar-picker-container {
  z-index: 30;
}
@media (max-width: 1280px) {
  .report-panel {
    grid-template-columns: minmax(280px, 1fr) minmax(280px, 1fr);
  }

  .dashboard-trend,
  .overview-head {
    grid-column: 1 / -1;
  }
}

@media (max-width: 860px) {
  .report-panel {
    grid-template-columns: 1fr;
  }

  .summary-metric-grid {
    grid-template-columns: 1fr;
  }
}

</style>

<style>
/*noinspection CssUnusedSymbol*/
body.bug-broadcast-page-active .footer.custom-render,
body.bug-broadcast-page-active .ant-pro-global-footer {
  display: none !important;
}
</style>
