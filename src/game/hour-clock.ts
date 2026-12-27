import {hourDurationMs} from './content';

// Single monotonic time source shared by the engine timer and the 3D replay.
export class HourClock {
  private hour=-1;
  private fraction=0;
  private started=0;
  private duration=0;
  read(now=performance.now()){
    return Math.min(1,this.fraction+(this.duration?Math.max(0,now-this.started)/this.duration:0));
  }
  progress(hour:number,now=performance.now()){
    return this.hour===hour?this.read(now):0;
  }
  minute(hour:number,now=performance.now()){
    // Only a committed engine tick may roll the hour or day forward.
    return Math.min(59,Math.floor(this.progress(hour,now)*60));
  }
  hold(now=performance.now()){
    this.fraction=this.read(now);
    this.duration=0;
  }
  begin(hour:number,speed:number,skip:boolean,now=performance.now()){
    this.hold(now);
    if(this.hour!==hour){this.fraction=0;this.hour=hour;}
    this.started=now;
    this.duration=skip?200:hourDurationMs(speed);
    return Math.ceil((1-this.fraction)*this.duration);
  }
}
