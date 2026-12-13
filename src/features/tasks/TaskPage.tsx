import {useParams} from 'react-router-dom';
import {useAxis} from '../../state/axis.js';
import {Button} from '../../components/ui/index.js';
import {TaskWorkspace} from './TaskDrawer.js';

// A full route, not a dialog. The keyed shared editor preserves one set of
// write contracts and resets drafts when the task or provider changes.
export function TaskPage(){
 const {id}=useParams();const {data,remote,authInfo,navigateTo}=useAxis();
 const task=data.tasks.find(t=>t.id===id);
 if(!task)return <div className="page task-page-final task-missing"><p className="eyebrow">TASK / UNAVAILABLE</p><h1>That task is not here</h1><p>It may have been deleted or may belong to another workspace. Archived tasks remain inspectable.</p><Button onClick={()=>navigateTo('/board')}>Back to Board</Button></div>;
 return <TaskWorkspace key={`${remote?'cloud':'local'}:${authInfo?.email??''}:${task.id}`} task={task} page/>;
}
