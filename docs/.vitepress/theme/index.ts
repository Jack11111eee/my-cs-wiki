import Layout from './Layout.vue'
import ContribCharts from './ContribCharts.vue'
import './fonts.css'
import './style.css'
import './home.css'
import './menu.css'
import './reading.css'

export default {
  Layout,
  enhanceApp({ app }) {
    app.component('ContribCharts', ContribCharts)
  },
}
