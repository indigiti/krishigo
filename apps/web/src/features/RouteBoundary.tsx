import {Component,type ReactNode} from 'react';
export default class RouteBoundary extends Component<{children:ReactNode},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){return this.state.failed?<section role="alert" className="surface-card"><h2>This workspace could not load</h2><p>The rest of KrishiGo is still available. Try reloading this page.</p><button className="btn btn-soft" onClick={()=>window.location.reload()}>Reload workspace</button></section>:this.props.children;}
}
