import Layout from './Layout.vue'
import ContribCharts from './ContribCharts.vue'
import './fonts.css'
import './style.css'

export default {
  Layout,
  enhanceApp({ app }) {
    app.component('ContribCharts', ContribCharts)
  },
}
