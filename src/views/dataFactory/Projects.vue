<template>
  <div class="factory-projects">
    <a-card title="环境与组织" :bordered="false">
      <a-form layout="vertical" class="form-stack">
        <a-form-item label="环境" required>
          <a-select :value="env" :disabled="running" @change="changeEnv">
            <a-select-option v-for="item in environments" :key="item" :value="item">{{ item }}</a-select-option>
          </a-select>
        </a-form-item>
        <a-form-item label="D&B_PC端token" required :validate-status="authError ? 'error' : ''" :help="authError">
          <div class="token-row">
            <a-input
              :value="token"
              :disabled="running"
              autocomplete="off"
              placeholder="请输入当前环境的 D&B PC 端 token"
              @change="editToken($event.target.value)"
              @pressEnter="findOrganizations" />
            <a-button :loading="querying" :disabled="running || !token.trim()" @click="findOrganizations">查询组织</a-button>
          </div>
        </a-form-item>
        <a-form-item v-if="hasContracts" label="CID 端 token" required>
          <a-input v-model.trim="cidToken" autocomplete="off" :disabled="running" placeholder="请输入当前环境有担保审核权限的 CID token" />
        </a-form-item>
        <a-form-item label="所属组织" required>
          <a-select
            v-model="tenant"
            show-search
            option-filter-prop="children"
            placeholder="选择 D&B 公司简称"
            :disabled="running || !verified"
            @change="changeTenant">
            <a-select-option v-for="org in organizations" :key="org.value" :value="org.value">{{ org.label }}</a-select-option>
          </a-select>
        </a-form-item>
      </a-form>
    </a-card>
    <a-card title="项目造数" :bordered="false">
      <a-form layout="vertical" class="form-stack">
        <a-form-item label="目标项目" :required="mode === 'existing'">
          <div class="field-stack">
            <a-radio-group v-model="mode" class="source-switch" aria-label="目标项目" :disabled="!ready || running" @change="changeMode">
              <a-radio-button value="new">新建项目</a-radio-button>
              <a-radio-button value="existing">使用已有项目</a-radio-button>
            </a-radio-group>
            <a-input
              v-if="mode === 'new'"
              v-model.trim="projectName"
              aria-label="项目名称（选填）"
              :disabled="!ready || running"
              :max-length="50"
              placeholder="项目名称（选填），留空自动生成，如 QA江南村12011435" />
            <a-select
              v-else
              :value="projectId"
              aria-label="选择已有项目"
              aria-required="true"
              :aria-busy="searchingProjects"
              :loading="searchingProjects"
              :dropdown-render="searchingProjects ? renderLoadingOptions : undefined"
              show-search
              :filter-option="false"
              :disabled="!ready || running"
              placeholder="输入项目名称搜索"
              @dropdownVisibleChange="open => open && searchProjects('')"
              @search="searchProjects"
              @change="chooseProject">
              <a-select-option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</a-select-option>
            </a-select>
          </div>
        </a-form-item>
        <a-form-item label="造数场景" required>
          <a-radio-group v-model="scenario" class="choices" aria-label="造数场景" :disabled="!ready || running" @change="changeScenario">
            <a-radio v-if="mode === 'new'" value="project">项目</a-radio>
            <a-radio value="house">项目户型</a-radio>
            <a-radio value="design">PC设计方案</a-radio>
            <a-radio v-if="env === 'test'" value="padEffects">PAD预见我的家（AI效果图）</a-radio>
            <a-radio value="quote">报价单</a-radio>
            <a-radio value="designContract">设计担保合同</a-radio>
            <a-radio value="constructionContract">施工担保合同</a-radio>
          </a-radio-group>
        </a-form-item>
        <a-form-item v-if="mode === 'existing' && createDesign" label="设计方案使用的户型" :required="!house">
          <div class="field-stack">
            <a-radio-group v-model="house" class="source-switch" aria-label="设计方案使用的户型" :disabled="running || !projectId">
              <a-radio-button :value="true">新建项目户型</a-radio-button>
              <a-radio-button :value="false">使用已有户型</a-radio-button>
            </a-radio-group>
            <a-select
              v-if="!house"
              v-model="houseId"
              aria-label="选择已有户型"
              aria-required="true"
              placeholder="请选择当前项目的户型"
              :loading="loading.houses"
              :aria-busy="loading.houses"
              :dropdown-render="loading.houses ? renderLoadingOptions : undefined"
              :disabled="running || !projectId"
              show-search
              option-filter-prop="children"
              @dropdownVisibleChange="open => open && loadOptions('houses', houseProject)">
              <a-select-option v-for="h in options.houses" :key="h.id" :value="h.id">{{ h.name }}</a-select-option>
            </a-select>
            <p v-if="houseProject && errors.houses" class="field-note option-error">{{ errors.houses }} <a-button type="link" size="small" @click="loadOptions('houses', houseProject)">重新查询</a-button></p>
            <p v-else-if="houseProject && !loading.houses && options.houses && !options.houses.length" class="field-note">当前项目没有可用户型，请选择「新建项目户型」。</p>
          </div>
        </a-form-item>
        <a-form-item v-if="mode === 'existing' && createQuote" label="报价使用的设计方案" :required="reuse">
          <div class="field-stack">
            <a-radio-group v-model="reuse" class="source-switch" aria-label="报价使用的设计方案" :disabled="running || !projectId">
              <a-radio-button :value="false">新建设计方案</a-radio-button>
              <a-radio-button :value="true">使用已有设计方案</a-radio-button>
            </a-radio-group>
            <a-select
              v-if="reuse"
              v-model="designId"
              aria-label="选择已有设计方案"
              aria-required="true"
              placeholder="请选择已有报价空间的设计方案"
              :loading="loading.designs"
              :aria-busy="loading.designs"
              :dropdown-render="loading.designs ? renderLoadingOptions : undefined"
              :disabled="running || !projectId"
              show-search
              option-filter-prop="children"
              @dropdownVisibleChange="open => open && loadOptions('designs', designProject)">
              <a-select-option v-for="d in options.designs" :key="d.id" :value="d.id">{{ d.name }}</a-select-option>
            </a-select>
            <p v-if="designProject && errors.designs" class="field-note option-error">{{ errors.designs }} <a-button type="link" size="small" @click="loadOptions('designs', designProject)">重新查询</a-button></p>
            <p v-else-if="designProject && !loading.designs && options.designs && !options.designs.length" class="field-note">当前项目没有可用于报价的设计方案。</p>
          </div>
        </a-form-item>
        <a-form-item v-if="constructionContract && mode === 'existing'" label="施工担保合同关联的报价单" :required="reuseQuote">
          <div class="field-stack">
            <a-radio-group v-model="reuseQuote" class="source-switch" aria-label="施工担保合同关联的报价单" :disabled="running || !projectId">
              <a-radio-button :value="false">新建报价单</a-radio-button>
              <a-radio-button :value="true">使用已有报价单</a-radio-button>
            </a-radio-group>
            <a-select
              v-if="reuseQuote"
              v-model="contractQuoteId"
              aria-label="选择已审核报价单"
              aria-required="true"
              placeholder="请选择当前项目已审核的报价单"
              :loading="loading.quotes"
              :aria-busy="loading.quotes"
              :dropdown-render="loading.quotes ? renderLoadingOptions : undefined"
              :disabled="running || !projectId"
              show-search
              option-filter-prop="children"
              @dropdownVisibleChange="open => open && loadOptions('quotes', quoteProject)">
              <a-select-option v-for="q in options.quotes" :key="q.id" :value="q.id">{{ q.name }}</a-select-option>
            </a-select>
            <p v-if="quoteProject && errors.quotes" class="field-note option-error">{{ errors.quotes }} <a-button type="link" size="small" @click="loadOptions('quotes', quoteProject)">重新查询</a-button></p>
            <p v-else-if="quoteProject && !loading.quotes && options.quotes && !options.quotes.length" class="field-note">当前项目没有可关联的报价单，可选择「新建报价单」。</p>
          </div>
        </a-form-item>
        <a-form-item v-if="hasContracts" label="是否签署">
          <a-radio-group v-model="sign" :disabled="running" aria-label="是否签署">
            <a-radio :value="false">否</a-radio><a-radio :value="true">{{ constructionContract ? '是，线下签署主子合同' : '是，线下签署' }}</a-radio>
          </a-radio-group>
        </a-form-item>
        <div class="form-actions">
          <a-button type="primary" icon="play-circle" :loading="running" :disabled="!canStart" @click="start">{{ running ? '造数中' : '一键创建' }}</a-button>
          <p v-if="statusError" class="field-note option-error" role="status">
            无法查询造数状态，{{ statusError }} <a-button type="link" size="small" @click="followLatest">重新查询</a-button>
          </p>
        </div>
      </a-form>
    </a-card>
    <a-card v-if="task || taskError" title="执行结果" :bordered="false" aria-live="polite">
      <a-button v-if="resultText" slot="extra" icon="copy" size="small" @click="copyResult">复制结果</a-button>
      <template v-if="task">
        <p v-if="task.error && failedStep">失败步骤：{{ failedStep }}</p>
        <p v-if="!taskError && task.error && task.failedAt" class="muted">失败时间 {{ task.failedAt }}</p>
        <dl v-if="resultRows.length">
          <div v-for="row in resultRows" :key="row.label">
            <dt>{{ row.label }}</dt>
            <dd>
              <a v-if="row.link" :href="row.value" target="_blank" rel="noopener noreferrer">{{ row.value }}</a>
              <template v-else>{{ row.value }}</template>
            </dd>
          </div>
        </dl>
      </template>
      <a-alert v-if="taskError" type="warning" show-icon :message="taskError" />
      <a-alert v-else-if="task && task.error" type="error" show-icon :message="task.error" :description="failureHint" />
    </a-card>
  </div>
</template>
<script>
import { listEnvironments, projectRequest, latestProjectRun, acknowledgeProjectRun } from '@/api/dataFactory'

export default {
  name: 'DataFactoryProjects',
  data () {
    return {
      environments: [],
      env: '',
      token: '',
      verified: false,
      authError: '',
      querying: false,
      tenant: undefined,
      organizations: [],
      mode: 'new',
      projectName: '',
      projectId: undefined,
      projects: [],
      searchingProjects: false,
      options: { houses: null, designs: null, quotes: null },
      loading: { houses: false, designs: false, quotes: false },
      errors: { houses: '', designs: '', quotes: '' },
      cidToken: '',
      scenario: 'project',
      sign: false,
      reuseQuote: false,
      contractQuoteId: undefined,
      houseId: undefined,
      house: false,
      reuse: false,
      designId: undefined,
      task: null,
      taskError: '',
      submitting: false,
      statusPhase: 'checking',
      statusError: '',
      statusVersion: 0,
      statusTimer: null,
      generation: 0,
      searchSeq: 0,
      timer: null
    }
  },
  computed: {
    userId () { const u = this.$store.getters.userInfo || {}; return u.id || u.username || u.userName || '' },
    storageKey () { return this.userId && this.env ? 'data-factory:dhb-pc:' + this.userId + ':' + this.env : '' },
    cidStorageKey () { return this.userId && this.env ? 'data-factory:project-cid:' + this.userId + ':' + this.env : '' },
    ready () { return this.verified && !!this.tenant },
    running () { return this.submitting || this.statusPhase === 'running' },
    constructionContract () { return this.scenario === 'constructionContract' },
    hasContracts () { return this.scenario === 'designContract' || this.constructionContract },
    createQuote () { return this.scenario === 'quote' || (this.constructionContract && !this.reuseQuote) },
    quoteProject () { return this.mode === 'existing' && this.constructionContract && this.reuseQuote && this.projectId },
    createDesign () { return this.scenario === 'design' || this.scenario === 'padEffects' || (this.createQuote && !this.reuse) },
    houseProject () { return this.mode === 'existing' && this.createDesign && !this.house && this.projectId },
    designProject () { return this.mode === 'existing' && this.createQuote && this.reuse && this.projectId },
    failedStep () { return this.task && this.task.error && this.task.steps && this.task.steps[this.task.index] },
    failureHint () {
      return this.task.result.projectId
        ? '可选择「使用已有项目」，在这个项目里重新创建所需数据。'
        : '可以重新点击「一键创建」。'
    },
    canStart () {
      if (!this.ready || !this.scenario || this.running || this.querying || this.statusPhase !== 'idle') return false
      if (this.hasContracts && !this.cidToken.trim()) return false
      if (this.mode === 'new') return true
      if (!this.projectId || this.scenario === 'project') return false
      if (this.quoteProject && (!this.contractQuoteId || this.loading.quotes || this.errors.quotes)) return false
      return (!this.houseProject || (this.houseId && !this.loading.houses && !this.errors.houses)) &&
        (!this.designProject || (this.designId && !this.loading.designs && !this.errors.designs))
    },
    resultRows () {
      const r = (this.task && this.task.result) || {}
      const child = r.constructionContract && r.constructionContract.child
      return [
        { label: '项目', value: r.projectName },
        { label: '项目链接', value: r.projectUrl, link: true },
        { label: '户型', value: r.houseName },
        { label: '设计方案', value: r.designName },
        { label: 'AI 效果图', value: r.padAdoptedCount != null ? `已采纳 ${r.padAdoptedCount} 个空间` : '' },
        { label: '已采纳空间', value: (r.padAdoptedSpaces || []).join('、') },
        { label: '报价使用的设计方案', value: r.quoteDesignName },
        { label: '报价单', value: r.quoteName },
        { label: '报价单 ID', value: r.quoteId },
        { label: '设计担保合同', value: r.designContract && r.designContract.name && [r.designContract.name, r.designContract.status].join(' · ') },
        { label: child ? '施工担保主合同' : '施工担保合同', value: r.constructionContract && r.constructionContract.name && [r.constructionContract.name, r.constructionContract.status].join(' · ') },
        { label: '施工非担保子合同', value: child && child.name && [child.name, child.status].join(' · ') },
        { label: '施工合同关联报价单', value: r.constructionContract && r.constructionContract.quoteName }
      ].filter(row => row.value != null && row.value !== '')
    },
    resultText () {
      const lines = this.resultRows.map(row => row.label + '：' + row.value)
      if (this.task && this.task.error) {
        if (this.failedStep) lines.push('失败步骤：' + this.failedStep)
        if (this.task.failedAt) lines.push('失败时间：' + this.task.failedAt)
        lines.push('失败原因：' + this.task.error)
      } else if (this.taskError) lines.push(this.taskError)
      return lines.join('\n')
    }
  },
  watch: {
    houseProject (id) { if (id) this.loadOptions('houses', id) },
    designProject (id) { if (id) this.loadOptions('designs', id) },
    quoteProject (id) { if (id) this.loadOptions('quotes', id) },
    createQuote (value) { if (!value) this.reuse = false },
    userId () {
      if (this.env) this.changeEnv(this.env)
      if (this.statusPhase !== 'paused') this.followLatest()
    }
  },
  async created () {
    try {
      this.environments = await listEnvironments()
      if (this.environments.length) this.loadEnvTokens(this.environments.includes('test') ? 'test' : this.environments[0])
    } catch (e) { this.authError = e.message }
  },
  mounted () { this.followLatest() },
  activated () { if (this.statusPhase === 'paused') this.followLatest() },
  deactivated () { this.pauseTracking() },
  beforeDestroy () { this.pauseTracking(); this.generation++; this.searchSeq++; clearTimeout(this.timer) },
  methods: {
    renderLoadingOptions () {
      const h = this.$createElement
      return h('div', { class: 'option-loading', attrs: { role: 'status' } }, [
        h('a-icon', { props: { type: 'loading' }, attrs: { 'aria-hidden': 'true' } }),
        '正在加载…'
      ])
    },
    async copyResult () {
      try {
        const text = this.resultText
        if (window.isSecureContext && navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text).catch(() => this.$copyText(text))
        } else {
          await this.$copyText(text)
        }
        this.$message.success('执行结果已复制')
      } catch (_) {
        this.$message.error('复制失败，请手动选择结果复制')
      }
    },
    clearTask () { this.task = null; this.taskError = '' },
    invalidate () {
      this.generation++
      this.verified = this.querying = false
      this.authError = ''; this.tenant = undefined; this.organizations = []
      this.clearProject(); this.clearTask()
    },
    changeEnv (value) {
      this.invalidate()
      this.loadEnvTokens(value)
    },
    loadEnvTokens (value) {
      if (value !== 'test' && this.scenario === 'padEffects') this.scenario = this.mode === 'new' ? 'project' : ''
      this.env = value; this.token = ''; this.cidToken = ''
      if (this.storageKey) this.token = localStorage.getItem(this.storageKey) || ''
      if (this.cidStorageKey) this.cidToken = localStorage.getItem(this.cidStorageKey) || ''
    },
    editToken (value) { this.invalidate(); this.token = value },
    async findOrganizations () {
      const token = this.token.trim()
      if (!token || this.running) return
      const generation = ++this.generation
      this.querying = true; this.authError = ''
      try {
        const orgs = await projectRequest('organizations', token, { env: this.env })
        if (generation !== this.generation) return
        if (!orgs.some(org => org.value === this.tenant)) {
          this.tenant = undefined
          this.clearProject()
          this.clearTask()
        }
        this.organizations = orgs
        this.verified = true
        this.token = token
        if (this.storageKey) localStorage.setItem(this.storageKey, token)
        this.$message.success('组织查询成功')
      } catch (e) { if (generation === this.generation) { this.verified = false; this.authError = e.message } } finally {
        if (generation === this.generation) this.querying = false
      }
    },
    clearProject () {
      this.searchSeq++
      clearTimeout(this.timer)
      this.searchingProjects = false
      this.projects = []
      this.chooseProject(undefined)
      this.reuseQuote = false
      this.reuse = false
    },
    changeTenant () {
      this.generation++; this.clearProject(); this.clearTask()
      if (this.mode === 'existing') this.searchProjects('')
    },
    changeScenario () {
      this.sign = this.reuse = this.reuseQuote = false
      this.house = this.scenario === 'padEffects'
    },
    changeMode () {
      this.clearProject()
      this.changeScenario()
      if (this.mode === 'existing') {
        if (this.scenario === 'project') this.scenario = ''
        this.searchProjects('')
      } else if (!this.scenario) this.scenario = 'project'
    },
    request (action, data, cidToken = '') {
      return projectRequest(action, this.token.trim(), { env: this.env, tenant: this.tenant, ...data }, cidToken)
    },
    searchProjects (keyword) {
      const seq = ++this.searchSeq
      this.searchingProjects = true
      clearTimeout(this.timer)
      this.timer = setTimeout(async () => {
        try {
          const list = await this.request('projects', { keyword })
          if (seq === this.searchSeq) this.projects = list
        } catch (e) {
          if (seq === this.searchSeq) this.$message.error(e.message)
        } finally {
          if (seq === this.searchSeq) this.searchingProjects = false
        }
      }, 220)
    },
    chooseProject (id) {
      if (id && id === this.projectId) return
      this.projectId = id
      this.houseId = this.designId = undefined
      this.contractQuoteId = undefined
      this.resetOptions()
    },
    resetOptions () {
      this.options = { houses: null, designs: null, quotes: null }
      this.loading = { houses: false, designs: false, quotes: false }
      this.errors = { houses: '', designs: '', quotes: '' }
    },
    async loadOptions (type, projectId) {
      const options = this.options
      if (!projectId || projectId !== this.projectId || this.loading[type]) return
      this.loading[type] = true
      this.errors[type] = ''
      try {
        const list = await this.request(type, { projectId })
        if (options !== this.options) return
        options[type] = list
        if (type === 'houses') {
          if (!list.some(row => row.id === this.houseId)) this.houseId = list.length === 1 ? list[0].id : undefined
        } else if (type === 'quotes') {
          if (!list.some(row => row.id === this.contractQuoteId)) this.contractQuoteId = undefined
        } else if (!list.some(row => row.id === this.designId)) {
          this.designId = undefined
        }
      } catch (e) {
        if (options === this.options) {
          options[type] = null
          this.errors[type] = e.message
        }
      } finally {
        if (options === this.options) this.loading[type] = false
      }
    },
    pauseTracking () {
      this.statusVersion++
      clearTimeout(this.statusTimer)
      this.submitting = false
      this.statusPhase = 'paused'
    },
    followLatest () {
      this.pauseTracking()
      this.statusPhase = 'checking'
      this.statusError = ''
      return this.checkStatus(this.statusVersion)
    },
    async checkStatus (version) {
      try {
        const latest = await latestProjectRun()
        if (version !== this.statusVersion) return
        this.statusError = ''
        if (latest.state === 'running') {
          this.statusPhase = 'running'
          this.statusTimer = setTimeout(() => this.checkStatus(version), 2000)
          return
        }
        if (latest.state === 'finished') {
          await this.showResult(latest.task, version)
        } else if (this.statusPhase === 'running') {
          this.$message.info('上一笔造数已结束，结果已领取或已过期')
        }
        if (version === this.statusVersion) this.statusPhase = 'idle'
      } catch (e) {
        if (version !== this.statusVersion) return
        this.statusError = e.message
        this.statusPhase = 'unavailable'
        if (!e.status || e.status >= 500) this.statusTimer = setTimeout(() => this.checkStatus(version), 3000)
      }
    },
    async showResult (result, version, cidToken = '', cidStorageKey = '') {
      this.taskError = ''
      this.task = result
      if (!result.done || result.error) {
        const reason = result.error || '造数未完成，请查看数据工厂错误日志'
        this.$message.error(this.failedStep ? this.failedStep + '失败：' + reason : reason, 8)
      } else {
        let saved = true
        if (cidToken && cidStorageKey) {
          try { localStorage.setItem(cidStorageKey, cidToken) } catch (_) { saved = false }
        }
        const r = result.result || {}
        if (r.padAdoptedCount > 0) {
          this.$message.success(`已采纳 ${r.padAdoptedCount} 个空间的效果图`)
        } else if (saved) this.$message.success('项目造数完成')
        else this.$message.warning('项目造数完成，浏览器未能保存 CID token，下次需重新填写')
      }
      await this.$nextTick()
      if (version === this.statusVersion && result.runId) {
        // If delivery of the acknowledgement fails, the unread result still expires on the server.
        acknowledgeProjectRun(result.runId).catch(() => {})
      }
    },
    async start () {
      if (!this.canStart) return
      const version = ++this.statusVersion
      const cidToken = this.hasContracts ? this.cidToken.trim() : ''
      const cidStorageKey = this.cidStorageKey
      this.clearTask()
      this.submitting = true
      try {
        const result = await this.request('create', {
          projectId: this.mode === 'existing' ? this.projectId : '',
          projectName: this.projectName,
          scenario: this.scenario,
          newHouse: !!(this.mode === 'existing' && this.createDesign && this.house),
          houseId: this.houseProject ? this.houseId : '',
          sign: this.hasContracts && this.sign,
          contractQuoteId: this.quoteProject ? this.contractQuoteId : '',
          designId: this.designProject ? this.designId : ''
        }, cidToken)
        if (version === this.statusVersion) await this.showResult(result, version, cidToken, cidStorageKey)
      } catch (e) {
        if (version === this.statusVersion) {
          this.taskError = e.message || '造数请求失败，请查看数据工厂错误日志'
          this.$message.error(this.taskError, 8)
          if (!e.status || e.status === 409 || e.status >= 500) {
            this.statusPhase = 'checking'
            this.checkStatus(version)
          }
        }
      } finally {
        if (version === this.statusVersion) {
          this.submitting = false
          if (this.mode === 'existing') {
            this.resetOptions()
            if (this.designProject) this.loadOptions('designs', this.designProject)
            if (this.houseProject) this.loadOptions('houses', this.houseProject)
            if (this.quoteProject) this.loadOptions('quotes', this.quoteProject)
          }
        }
      }
    }
  }
}
</script>
<style scoped>
.factory-projects { padding: 24px; min-height: calc(100vh - 64px); background: linear-gradient(135deg, #f1f7fe, #f5f7fb 55%, #fff); }
.factory-projects .ant-card { margin-bottom: 16px; border-radius: 12px; }
.form-stack { max-width: 720px; }
.form-stack .ant-form-item { margin-bottom: 24px; }
.form-stack .ant-form-item:last-child { margin-bottom: 0; }
.form-stack >>> .ant-form-item-label { padding-bottom: 8px; }
.form-stack >>> .ant-form-item-label > label { display: inline-flex; align-items: baseline; color: #344254; font-weight: 500; }
.form-stack >>> .ant-form-item-required::before { order: 1; margin: 0 0 0 4px; }
.field-stack { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
.source-switch { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); width: 100%; max-width: 320px; }
.source-switch .ant-radio-button-wrapper { height: auto; min-height: 34px; padding: 0 6px; text-align: center; line-height: 32px; }
.source-switch .ant-radio-button-wrapper:first-child { border-radius: 5px 0 0 5px; }
.source-switch .ant-radio-button-wrapper:last-child { border-radius: 0 5px 5px 0; }
.source-switch .ant-radio-button-wrapper-checked:not(.ant-radio-button-wrapper-disabled) { background: #eaf5ff; }
.form-actions { border-top: 1px solid #edf0f4; padding-top: 20px; }
.token-row { display: flex; align-items: center; gap: 8px; }
.token-row .ant-input { min-width: 0; }
.choices { display: flex; flex-wrap: wrap; gap: 8px 24px; }
.choices .ant-radio-wrapper { margin: 0; }
.field-note, .muted, dt { color: #627386; }
.field-note { margin: 0; font-size: 13px; line-height: 1.6; }
.option-error { color: #f5222d; }
.option-loading { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 12px; color: #627386; }
dl { display: grid; gap: 8px; }
dl div { display: flex; flex-wrap: wrap; gap: 12px; }
dt { min-width: 88px; }
dd { overflow-wrap: anywhere; margin: 0; }
.ant-alert { margin: 12px 0; }
@media (max-width: 575px) {
  .factory-projects { padding: 12px; }
  .factory-projects >>> .ant-card-body { padding: 16px; }
  .form-stack .ant-form-item { margin-bottom: 20px; }
  .source-switch { max-width: 100%; }
}
</style>
